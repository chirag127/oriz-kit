import { describe, expect, it } from 'vitest';
import {
  CONSENT_STORAGE_KEY,
  CONSENT_VERSION,
  createConsentChoice,
  hasGlobalPrivacyControl,
  parseStoredConsent,
  readConsent,
  writeConsent,
} from '../src/index.js';
import { MemoryStorage, ThrowingStorage } from './storage.js';

describe('consent choice', () => {
  const now = new Date('2026-12-10T00:00:00Z');

  it('defaults every optional service to off', () => {
    expect(createConsentChoice({}, now)).toEqual({
      version: CONSENT_VERSION,
      updatedAt: now.toISOString(),
      analytics: false,
      behaviour: false,
      surveys: false,
      adsOptOut: false,
    });
  });

  it('round-trips through storage under the oriz-in key', () => {
    const storage = new MemoryStorage();
    const choice = createConsentChoice({ analytics: true });
    expect(writeConsent(choice, storage)).toBe(true);
    expect(storage.getItem(CONSENT_STORAGE_KEY)).not.toBeNull();
    expect(readConsent(storage)).toEqual(choice);
  });

  it('supports a custom storage key', () => {
    const storage = new MemoryStorage();
    const choice = createConsentChoice({ behaviour: true });
    writeConsent(choice, storage, 'site_consent');
    expect(readConsent(storage)).toBeNull();
    expect(readConsent(storage, 'site_consent')).toEqual(choice);
  });

  it('rejects garbage, old versions, expired choices and non-boolean flags', () => {
    expect(parseStoredConsent(null, now)).toBeNull();
    expect(parseStoredConsent('not json', now)).toBeNull();
    expect(parseStoredConsent('null', now)).toBeNull();
    expect(parseStoredConsent(JSON.stringify({ version: 0, updatedAt: now.toISOString() }), now)).toBeNull();
    const old = createConsentChoice({ analytics: true }, new Date('2026-01-01T00:00:00Z'));
    expect(parseStoredConsent(JSON.stringify(old), now)).toBeNull();
    const stringy = { ...createConsentChoice({}, now), analytics: 'yes' };
    expect(parseStoredConsent(JSON.stringify(stringy), now)?.analytics).toBe(false);
  });

  it('survives blocked storage', () => {
    const storage = new ThrowingStorage();
    expect(writeConsent(createConsentChoice({}), storage)).toBe(false);
    expect(readConsent(storage)).toBeNull();
    expect(readConsent(undefined)).toBeNull();
  });

  it('reads Global Privacy Control', () => {
    expect(hasGlobalPrivacyControl({ globalPrivacyControl: true } as unknown as Navigator)).toBe(true);
    expect(hasGlobalPrivacyControl({} as Navigator)).toBe(false);
    expect(hasGlobalPrivacyControl(undefined)).toBe(false);
  });
});
