# @chirag127/oriz-telegram

Send-only Telegram alerts with the user's own bot.

- The user creates a bot with BotFather and pastes its token and their chat id.
- The token is encrypted with AES-256-GCM (WebCrypto). The key comes from a Worker secret. The user's id is bound as additional data, so a record only decrypts for its owner.
- Only `getMe` and `sendMessage` are called. There is no webhook and no `getUpdates`, so the user's bot keeps working with their other tools.
- The token is never logged. Errors never contain the token or the Telegram URL, and fetch errors are replaced so their URL is dropped.
- A verify step checks the token and sends a test message.
- Zero runtime dependencies. Works in Cloudflare Workers, browsers and Node 22.14 or later.

## Install

```bash
pnpm add @chirag127/oriz-telegram
```

## Set up the key

Create a 32-byte key once and store it as a Worker secret:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))" | wrangler secret put TELEGRAM_TOKEN_KEY
```

`generateTokenKey()` returns the same kind of value.

## Worker usage

```ts
import {
  encryptToken,
  importTokenKey,
  maskToken,
  sendWithEncryptedToken,
  TelegramError,
  verifyTelegram,
} from '@chirag127/oriz-telegram';

// Settings form: verify, then store the encrypted token (for example in D1, keyed by uid).
export async function saveTelegram(env: Env, uid: string, token: string, chatId: string) {
  await verifyTelegram({ token, chatId }); // getMe + test message
  const key = await importTokenKey(env.TELEGRAM_TOKEN_KEY);
  const record = await encryptToken(token, key, uid);
  await env.DB.prepare(
    'INSERT OR REPLACE INTO telegram_links (uid, chat_id, ciphertext, iv, key_version, token_hint) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(uid, chatId, record.ciphertext, record.iv, record.keyVersion, maskToken(token))
    .run();
}

// Cron Worker: send an alert.
export async function sendAlert(env: Env, row: TelegramLinkRow, text: string) {
  const key = await importTokenKey(env.TELEGRAM_TOKEN_KEY);
  try {
    await sendWithEncryptedToken({
      record: { ciphertext: row.ciphertext, iv: row.iv, keyVersion: row.key_version },
      key,
      owner: row.uid,
      chatId: row.chat_id,
      text,
    });
  } catch (error) {
    if (error instanceof TelegramError && (error.code === 'invalid_token' || error.code === 'blocked')) {
      // Turn alerts off for this user and ask them to reconnect.
    } else if (error instanceof TelegramError && error.code === 'rate_limited') {
      // Retry after error.retryAfter seconds.
    } else {
      throw error;
    }
  }
}
```

Return only `token_hint` (for example `****sawQ`) to the browser, never the token.

## API

| Export                                                         | What it does                                                                                                                                                               |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `generateTokenKey()`                                           | New random 32-byte key, base64.                                                                                                                                            |
| `importTokenKey(secret)`                                       | Imports the secret as a non-extractable AES-GCM key.                                                                                                                       |
| `encryptToken(token, key, owner, keyVersion?)`                 | Returns `{ ciphertext, iv, keyVersion }`. Fresh 12-byte IV each call.                                                                                                      |
| `decryptToken(record, key, owner)`                             | Returns the token, or throws `decrypt_failed`.                                                                                                                             |
| `verifyTelegram({ token, chatId, text? })`                     | `getMe`, then a test message. Returns `{ botUsername, messageId }`.                                                                                                        |
| `sendMessage({ token, chatId, text, ... })`                    | Sends one plain-text message (1 to 4096 characters).                                                                                                                       |
| `sendWithEncryptedToken({ record, key, owner, chatId, text })` | Decrypts only for this send.                                                                                                                                               |
| `getBot(token)`                                                | Calls `getMe`.                                                                                                                                                             |
| `isValidBotToken`, `isValidChatId`, `maskToken`                | Input checks and the display hint.                                                                                                                                         |
| `TelegramError`                                                | `code` is one of `invalid_input`, `invalid_token`, `chat_not_found`, `blocked`, `rate_limited`, `telegram_error`, `network`, `decrypt_failed`. `retryAfter` is set on 429. |

Every network function takes an optional `fetch` and `signal`, so tests run with no network.

## Telegram limits

- About 1 message per second per chat, 20 per minute in a group, and about 30 per second per bot. Each user has their own bot, so the 30 per second limit is per user.
- The user must send any message to their bot before it can write to them. Until then Telegram answers "chat not found".
