import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VERIFY_TEXT,
  encryptToken,
  generateTokenKey,
  getBot,
  importTokenKey,
  isValidBotToken,
  isValidChatId,
  MAX_MESSAGE_LENGTH,
  maskToken,
  sendMessage,
  sendWithEncryptedToken,
  TelegramError,
  verifyTelegram,
} from '../src/index.js';
import { fakeFetch } from './fake-fetch.js';

const TOKEN = '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsawQ';
const OK_SEND = { body: { ok: true, result: { message_id: 42 } } };
const OK_ME = { body: { ok: true, result: { id: 123456789, is_bot: true, username: 'my_alerts_bot' } } };

function expectNoToken(error: unknown): void {
  const text = `${String(error)} ${JSON.stringify(error)} ${(error as Error).stack ?? ''}`;
  expect(text).not.toContain(TOKEN);
  expect(text).not.toContain('AAHdqTcv');
  expect(text).not.toContain('api.telegram.org');
}

describe('validators', () => {
  it('checks the bot token format', () => {
    expect(isValidBotToken(TOKEN)).toBe(true);
    expect(isValidBotToken('123:short')).toBe(false);
    expect(isValidBotToken(`${TOKEN}/sendMessage`)).toBe(false);
    expect(isValidBotToken('')).toBe(false);
  });

  it('checks chat ids', () => {
    expect(isValidChatId('987654321')).toBe(true);
    expect(isValidChatId('-1001234567890')).toBe(true);
    expect(isValidChatId(987654321)).toBe(true);
    expect(isValidChatId('@my_channel')).toBe(true);
    expect(isValidChatId('0')).toBe(false);
    expect(isValidChatId('abc')).toBe(false);
    expect(isValidChatId(1.5)).toBe(false);
  });

  it('masks all but the last 4 characters', () => {
    expect(maskToken(TOKEN)).toBe('****sawQ');
    expect(maskToken('abc')).toBe('****');
  });
});

describe('sendMessage', () => {
  it('posts JSON to sendMessage and returns the message id', async () => {
    const { fetch, calls } = fakeFetch([OK_SEND]);
    await expect(sendMessage({ token: TOKEN, chatId: '987654321', text: 'Nifty mood: Fear', fetch })).resolves.toEqual({
      messageId: 42,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    expect(calls[0]?.method).toBe('POST');
    expect(calls[0]?.body).toEqual({
      chat_id: '987654321',
      text: 'Nifty mood: Fear',
      link_preview_options: { is_disabled: true },
    });
  });

  it('passes the silent and link preview options', async () => {
    const { fetch, calls } = fakeFetch([OK_SEND]);
    await sendMessage({
      token: TOKEN,
      chatId: 5,
      text: 'x',
      disableNotification: true,
      disableLinkPreview: false,
      fetch,
    });
    expect(calls[0]?.body).toEqual({ chat_id: 5, text: 'x', disable_notification: true });
  });

  it('rejects bad input before any request', async () => {
    const { fetch, calls } = fakeFetch([]);
    await expect(sendMessage({ token: 'bad', chatId: '1', text: 'x', fetch })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(sendMessage({ token: TOKEN, chatId: 'nope', text: 'x', fetch })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(sendMessage({ token: TOKEN, chatId: '1', text: '', fetch })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(
      sendMessage({ token: TOKEN, chatId: '1', text: 'a'.repeat(MAX_MESSAGE_LENGTH + 1), fetch }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
    expect(calls).toHaveLength(0);
  });

  it.each([
    [401, { ok: false, error_code: 401, description: 'Unauthorized' }, 'invalid_token'],
    [403, { ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' }, 'blocked'],
    [400, { ok: false, error_code: 400, description: 'Bad Request: chat not found' }, 'chat_not_found'],
    [400, { ok: false, error_code: 400, description: 'Bad Request: message is too long' }, 'telegram_error'],
  ] as const)('maps HTTP %i to %j', async (status, body, code) => {
    const { fetch } = fakeFetch([{ status, body }]);
    const error = await sendMessage({ token: TOKEN, chatId: '1', text: 'x', fetch }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TelegramError);
    expect(error).toMatchObject({ code, status });
    expectNoToken(error);
  });

  it('reports retry_after on 429', async () => {
    const { fetch } = fakeFetch([
      {
        status: 429,
        body: { ok: false, error_code: 429, description: 'Too Many Requests', parameters: { retry_after: 7 } },
      },
    ]);
    await expect(sendMessage({ token: TOKEN, chatId: '1', text: 'x', fetch })).rejects.toMatchObject({
      code: 'rate_limited',
      retryAfter: 7,
    });
  });

  it('drops the URL from network errors', async () => {
    const { fetch } = fakeFetch([new TypeError(`fetch failed: https://api.telegram.org/bot${TOKEN}/sendMessage`)]);
    const error = await sendMessage({ token: TOKEN, chatId: '1', text: 'x', fetch }).catch((e: unknown) => e);
    expect(error).toMatchObject({ code: 'network' });
    expect((error as Error).cause).toBeUndefined();
    expectNoToken(error);
  });

  it('masks the token if Telegram echoes it back', async () => {
    const { fetch } = fakeFetch([{ status: 400, body: { ok: false, error_code: 400, description: `bad ${TOKEN}` } }]);
    const error = await sendMessage({ token: TOKEN, chatId: '1', text: 'x', fetch }).catch((e: unknown) => e);
    expect((error as Error).message).toContain('****sawQ');
    expectNoToken(error);
  });

  it('handles a non-JSON error body', async () => {
    const fetch = async () => new Response('<html>bad gateway</html>', { status: 502 });
    await expect(sendMessage({ token: TOKEN, chatId: '1', text: 'x', fetch })).rejects.toMatchObject({
      code: 'telegram_error',
      status: 502,
    });
  });
});

describe('verifyTelegram', () => {
  it('checks the token with getMe, then sends the test message', async () => {
    const { fetch, calls } = fakeFetch([OK_ME, OK_SEND]);
    await expect(verifyTelegram({ token: TOKEN, chatId: '987654321', fetch })).resolves.toEqual({
      botUsername: 'my_alerts_bot',
      messageId: 42,
    });
    expect(calls.map((c) => c.url.split('/').pop())).toEqual(['getMe', 'sendMessage']);
    expect(calls[0]?.method).toBe('GET');
    expect(calls[1]?.body).toMatchObject({ chat_id: '987654321', text: DEFAULT_VERIFY_TEXT });
  });

  it('stops after getMe when the token is rejected', async () => {
    const { fetch, calls } = fakeFetch([
      { status: 401, body: { ok: false, error_code: 401, description: 'Unauthorized' } },
    ]);
    await expect(verifyTelegram({ token: TOKEN, chatId: '1', fetch })).rejects.toMatchObject({ code: 'invalid_token' });
    expect(calls).toHaveLength(1);
  });

  it('never touches webhook or update methods', async () => {
    const { fetch, calls } = fakeFetch([OK_ME, OK_SEND, OK_ME]);
    await verifyTelegram({ token: TOKEN, chatId: '1', text: 'hi', fetch });
    await getBot(TOKEN, { fetch });
    for (const call of calls) {
      expect(call.url).not.toMatch(/setWebhook|deleteWebhook|getUpdates|getWebhookInfo/);
    }
  });
});

describe('sendWithEncryptedToken', () => {
  it('decrypts the stored token only for the send', async () => {
    const key = await importTokenKey(generateTokenKey());
    const record = await encryptToken(TOKEN, key, 'uid-1');
    const { fetch, calls } = fakeFetch([OK_SEND]);
    await expect(
      sendWithEncryptedToken({ record, key, owner: 'uid-1', chatId: '1', text: 'IPO GMP update', fetch }),
    ).resolves.toEqual({ messageId: 42 });
    expect(calls[0]?.url).toContain(`/bot${TOKEN}/sendMessage`);
  });

  it('refuses a record that belongs to another owner', async () => {
    const key = await importTokenKey(generateTokenKey());
    const record = await encryptToken(TOKEN, key, 'uid-1');
    const { fetch, calls } = fakeFetch([]);
    await expect(
      sendWithEncryptedToken({ record, key, owner: 'uid-2', chatId: '1', text: 'x', fetch }),
    ).rejects.toMatchObject({ code: 'decrypt_failed' });
    expect(calls).toHaveLength(0);
  });
});
