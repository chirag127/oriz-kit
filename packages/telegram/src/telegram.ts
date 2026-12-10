// Send-only Telegram Bot API client for a user's own bot.
// Only `getMe` and `sendMessage` can be called: no webhook, no getUpdates, so the user's bot stays free for other tools.
// The token sits in the URL path, so this module never logs, never puts the URL in an error, and drops fetch causes.

import { decryptToken, type EncryptedToken } from './crypto.js';
import { TelegramError } from './errors.js';

export const TELEGRAM_API_BASE = 'https://api.telegram.org';
/** Telegram's limit for one message text. */
export const MAX_MESSAGE_LENGTH = 4096;
export const DEFAULT_VERIFY_TEXT = 'Telegram alerts are connected. You will get your alerts in this chat.';

const ALLOWED_METHODS = ['getMe', 'sendMessage'] as const;
type TelegramMethod = (typeof ALLOWED_METHODS)[number];

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const TOKEN_PATTERN = /^[0-9]{1,20}:[A-Za-z0-9_-]{30,100}$/;
const NUMERIC_CHAT_PATTERN = /^-?[0-9]{1,20}$/;
const CHANNEL_CHAT_PATTERN = /^@[A-Za-z][A-Za-z0-9_]{4,31}$/;

export function isValidBotToken(token: string): boolean {
  return TOKEN_PATTERN.test(token);
}

export function isValidChatId(chatId: string | number): boolean {
  if (typeof chatId === 'number') return Number.isSafeInteger(chatId) && chatId !== 0;
  return (NUMERIC_CHAT_PATTERN.test(chatId) && !/^-?0+$/.test(chatId)) || CHANNEL_CHAT_PATTERN.test(chatId);
}

/** Shows only the last 4 characters, for settings pages. */
export function maskToken(token: string): string {
  return token.length <= 4 ? '****' : `****${token.slice(-4)}`;
}

interface TelegramResponse<T> {
  ok: boolean;
  result?: T;
  error_code?: number;
  description?: string;
  parameters?: { retry_after?: number };
}

function safeDescription(description: string | undefined, token: string): string {
  const text = (description ?? 'Telegram returned an error.').split(token).join(maskToken(token));
  return text.slice(0, 300);
}

function toError(status: number, body: TelegramResponse<unknown> | undefined, token: string): TelegramError {
  const description = safeDescription(body?.description, token);
  const code = body?.error_code ?? status;
  if (code === 401) return new TelegramError('invalid_token', 'The bot token was rejected by Telegram.', { status });
  if (code === 403) return new TelegramError('blocked', `Telegram refused the message: ${description}`, { status });
  if (code === 429) {
    const retryAfter = body?.parameters?.retry_after;
    return new TelegramError('rate_limited', 'Telegram rate limit hit.', {
      status,
      ...(typeof retryAfter === 'number' ? { retryAfter } : {}),
    });
  }
  if (code === 400 && /chat not found/i.test(description)) {
    return new TelegramError('chat_not_found', 'Chat not found. Send any message to your bot first.', { status });
  }
  return new TelegramError('telegram_error', description, { status });
}

async function callTelegram<T>(
  method: TelegramMethod,
  token: string,
  payload: Record<string, unknown> | undefined,
  fetchImpl: FetchLike,
  signal?: AbortSignal,
): Promise<T> {
  if (!ALLOWED_METHODS.includes(method)) throw new TelegramError('invalid_input', 'Method not allowed.');
  if (!isValidBotToken(token)) throw new TelegramError('invalid_input', 'The bot token has the wrong format.');
  const init: RequestInit = payload
    ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) }
    : { method: 'GET' };
  if (signal) init.signal = signal;

  let response: Response;
  try {
    response = await fetchImpl(`${TELEGRAM_API_BASE}/bot${token}/${method}`, init);
  } catch {
    // The original error can carry the request URL, which holds the token. Drop it.
    throw new TelegramError('network', 'Could not reach Telegram.');
  }

  let body: TelegramResponse<T> | undefined;
  try {
    body = (await response.json()) as TelegramResponse<T>;
  } catch {
    body = undefined;
  }
  if (!response.ok || !body?.ok || body.result === undefined) throw toError(response.status, body, token);
  return body.result;
}

export interface BotInfo {
  id: number;
  username: string;
}

/** Checks the token with `getMe`. */
export async function getBot(
  token: string,
  options: { fetch?: FetchLike; signal?: AbortSignal } = {},
): Promise<BotInfo> {
  const result = await callTelegram<{ id: number; username?: string }>(
    'getMe',
    token,
    undefined,
    options.fetch ?? fetch,
    options.signal,
  );
  return { id: result.id, username: result.username ?? '' };
}

export interface SendMessageOptions {
  token: string;
  chatId: string | number;
  text: string;
  disableNotification?: boolean;
  disableLinkPreview?: boolean;
  fetch?: FetchLike;
  signal?: AbortSignal;
}

/** Sends one plain-text message. Returns the Telegram message id. */
export async function sendMessage(options: SendMessageOptions): Promise<{ messageId: number }> {
  const { token, chatId, text } = options;
  if (!isValidChatId(chatId)) throw new TelegramError('invalid_input', 'The chat id has the wrong format.');
  if (text.length === 0 || text.length > MAX_MESSAGE_LENGTH) {
    throw new TelegramError('invalid_input', `Message text must be 1 to ${MAX_MESSAGE_LENGTH} characters.`);
  }
  const payload: Record<string, unknown> = { chat_id: chatId, text };
  if (options.disableNotification) payload.disable_notification = true;
  if (options.disableLinkPreview ?? true) payload.link_preview_options = { is_disabled: true };
  const result = await callTelegram<{ message_id: number }>(
    'sendMessage',
    token,
    payload,
    options.fetch ?? fetch,
    options.signal,
  );
  return { messageId: result.message_id };
}

export interface VerifyOptions {
  token: string;
  chatId: string | number;
  text?: string;
  fetch?: FetchLike;
  signal?: AbortSignal;
}

/** Verify step for the settings form: checks the token, then sends a test message to the chat. */
export async function verifyTelegram(options: VerifyOptions): Promise<{ botUsername: string; messageId: number }> {
  const shared = {
    ...(options.fetch ? { fetch: options.fetch } : {}),
    ...(options.signal ? { signal: options.signal } : {}),
  };
  const bot = await getBot(options.token, shared);
  const { messageId } = await sendMessage({
    token: options.token,
    chatId: options.chatId,
    text: options.text ?? DEFAULT_VERIFY_TEXT,
    ...shared,
  });
  return { botUsername: bot.username, messageId };
}

export interface SendEncryptedOptions extends Omit<SendMessageOptions, 'token'> {
  record: EncryptedToken;
  key: CryptoKey;
  owner: string;
}

/** Decrypts the stored token only for this send, then sends. The plain token never leaves this call. */
export async function sendWithEncryptedToken(options: SendEncryptedOptions): Promise<{ messageId: number }> {
  const { record, key, owner, ...rest } = options;
  const token = await decryptToken(record, key, owner);
  return sendMessage({ ...rest, token });
}
