import { describe, expect, it } from 'vitest';
import { decryptToken, encryptToken, generateTokenKey, importTokenKey, TelegramError } from '../src/index.js';

const TOKEN = '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsawQ';

describe('token encryption', () => {
  it('round-trips a token for the same owner', async () => {
    const key = await importTokenKey(generateTokenKey());
    const record = await encryptToken(TOKEN, key, 'uid-1');
    expect(record.keyVersion).toBe(1);
    expect(await decryptToken(record, key, 'uid-1')).toBe(TOKEN);
  });

  it('never stores the token in plain text and uses a fresh IV each time', async () => {
    const key = await importTokenKey(generateTokenKey());
    const a = await encryptToken(TOKEN, key, 'uid-1');
    const b = await encryptToken(TOKEN, key, 'uid-1');
    expect(JSON.stringify(a)).not.toContain(TOKEN);
    expect(JSON.stringify(a)).not.toContain('AAHdqTcv');
    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext);
    expect(atob(a.iv)).toHaveLength(12);
  });

  it('fails for another owner, another key or a tampered record', async () => {
    const key = await importTokenKey(generateTokenKey());
    const other = await importTokenKey(generateTokenKey());
    const record = await encryptToken(TOKEN, key, 'uid-1');
    await expect(decryptToken(record, key, 'uid-2')).rejects.toMatchObject({ code: 'decrypt_failed' });
    await expect(decryptToken(record, other, 'uid-1')).rejects.toMatchObject({ code: 'decrypt_failed' });
    const bytes = Uint8Array.from(atob(record.ciphertext), (c) => c.charCodeAt(0));
    bytes[0] = (bytes[0] ?? 0) ^ 1;
    const tampered = { ...record, ciphertext: btoa(String.fromCharCode(...bytes)) };
    await expect(decryptToken(tampered, key, 'uid-1')).rejects.toBeInstanceOf(TelegramError);
  });

  it('keeps the key version for rotation', async () => {
    const key = await importTokenKey(generateTokenKey());
    expect((await encryptToken(TOKEN, key, 'uid-1', 2)).keyVersion).toBe(2);
  });

  it('accepts base64url secrets and rejects keys of the wrong size', async () => {
    const secret = generateTokenKey().replace(/\+/g, '-').replace(/\//g, '_');
    await expect(importTokenKey(secret)).resolves.toBeDefined();
    await expect(importTokenKey(btoa('short'))).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(importTokenKey('%%%')).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('imports a non-extractable key', async () => {
    const key = await importTokenKey(generateTokenKey());
    expect(key.extractable).toBe(false);
    await expect(crypto.subtle.exportKey('raw', key)).rejects.toThrow();
  });

  it('requires an owner', async () => {
    const key = await importTokenKey(generateTokenKey());
    await expect(encryptToken(TOKEN, key, '')).rejects.toMatchObject({ code: 'invalid_input' });
  });
});
