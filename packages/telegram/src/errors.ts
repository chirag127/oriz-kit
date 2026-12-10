// Error types. Messages never contain the bot token or a Telegram URL, so they are safe to log or show.

export type TelegramErrorCode =
  | 'invalid_input'
  | 'invalid_token'
  | 'chat_not_found'
  | 'blocked'
  | 'rate_limited'
  | 'telegram_error'
  | 'network'
  | 'decrypt_failed';

export class TelegramError extends Error {
  override readonly name = 'TelegramError';
  readonly code: TelegramErrorCode;
  /** HTTP status from Telegram, when there was a response. */
  readonly status: number | undefined;
  /** Seconds to wait before retrying, from Telegram's `parameters.retry_after` (429 only). */
  readonly retryAfter: number | undefined;

  constructor(code: TelegramErrorCode, message: string, options: { status?: number; retryAfter?: number } = {}) {
    super(message);
    this.code = code;
    this.status = options.status;
    this.retryAfter = options.retryAfter;
  }
}
