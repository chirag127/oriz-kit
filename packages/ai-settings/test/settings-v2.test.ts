import { describe, expect, it } from 'vitest';
import {
  checkDownload,
  createAiSettingsStore,
  DEFAULT_DOWNLOAD_RULES,
  exportSettings,
  migrateOrder,
  parseSettings,
  parseSettingsImport,
  privacyFor,
  readDownloadEnv,
  SETTINGS_EXPORT_FORMAT,
  SETTINGS_SCHEMA,
  strictestPrivacy,
} from '../src/store.js';

describe('schema 2 settings', () => {
  it('parses timeouts, retries, Ollama URL, privacy per feature, English and download rules', () => {
    const s = parseSettings({
      schema: 2,
      timeouts: { g4f: 5000, nope: 1, groq: -5, pollinations: 999_999 },
      retries: { g4f: 9, grexlabs: 0, groq: 1.7 },
      ollamaUrl: 'http://localhost:11434',
      featurePrivacy: { headline: 'no-log', 'alt-text': 'local', 'bad id!': 'any', x: 'nope' },
      english: false,
      downloads: { wifiOnlyAboveMb: 20, maxMb: 'big', allowOnPhones: false },
    });
    expect(s.timeouts).toEqual({ g4f: 5000, pollinations: 300_000 });
    expect(s.retries).toEqual({ g4f: 5, grexlabs: 0, groq: 1 });
    expect(s.ollamaUrl).toBe('http://localhost:11434');
    expect(s.featurePrivacy).toEqual({ headline: 'no-log', 'alt-text': 'local' });
    expect(s.english).toBe(false);
    expect(s.downloads).toEqual({ wifiOnlyAboveMb: 20, maxMb: DEFAULT_DOWNLOAD_RULES.maxMb, allowOnPhones: false });
    expect(s.schema).toBe(SETTINGS_SCHEMA);
  });

  it('migrates a schema 1 order: gpt4free before Pollinations, GrexLabs after it, Ollama after LLM7', () => {
    const v1 = ['gemini', 'pollinations', 'chrome-ai', 'llm7'];
    expect(migrateOrder(v1, 1)).toEqual([
      'gemini',
      'g4f',
      'g4f-oss',
      'g4f-nvidia',
      'g4f-groq',
      'g4f-community',
      'pollinations',
      'grexlabs',
      'chrome-ai',
      'llm7',
      'ollama',
    ]);
    // Gemini was first, so the schema 3 migration keeps own keys first; each group stays one block.
    const migrated = parseSettings({ order: v1 });
    expect(migrated.keysFirst).toBe(true);
    expect(migrated.order.slice(0, 13)).toEqual([
      'gemini',
      'openrouter',
      'groq',
      'cohere',
      'anthropic',
      'custom',
      'g4f',
      'g4f-oss',
      'g4f-nvidia',
      'g4f-groq',
      'g4f-community',
      'pollinations',
      'grexlabs',
    ]);
    // A schema 2 order is kept as the user set it.
    expect(parseSettings({ schema: 2, order: ['pollinations', 'g4f'] }).order.slice(0, 2)).toEqual([
      'pollinations',
      'g4f',
    ]);
  });
});

describe('import and export', () => {
  it('exports without keys by default and with keys on request', () => {
    const s = parseSettings({ schema: 2, keys: { groq: 'secret' }, models: { g4f: 'auto' }, updatedAt: 5 });
    const plain = JSON.parse(exportSettings(s));
    expect(plain.format).toBe(SETTINGS_EXPORT_FORMAT);
    expect(plain.settings.keys).toBeUndefined();
    expect(plain.settings.updatedAt).toBeUndefined();
    expect(plain.settings.models).toEqual({ g4f: 'auto' });
    expect(JSON.parse(exportSettings(s, { includeKeys: true })).settings.keys).toEqual({ groq: 'secret' });
  });

  it('importing a file without keys keeps the keys on this device', () => {
    const store = createAiSettingsStore({ storage: null, now: () => 1000 });
    store.update({ keys: { groq: 'mine' }, order: ['groq'] });
    const file = exportSettings(parseSettings({ schema: 2, order: ['pollinations'], retries: { g4f: 0 } }));
    store.importJson(file);
    expect(store.get().keys).toEqual({ groq: 'mine' });
    expect(store.get().order[0]).toBe('pollinations');
    expect(store.get().retries).toEqual({ g4f: 0 });
    store.importJson(store.exportJson({ includeKeys: true }));
    expect(store.get().keys).toEqual({ groq: 'mine' });
  });

  it('rejects invalid files with a readable error', () => {
    expect(() => parseSettingsImport('not json')).toThrow('not a valid settings file');
    expect(() => parseSettingsImport('[1,2]')).toThrow('not an AI settings file');
    expect(parseSettingsImport(JSON.stringify({ english: false }))).toMatchObject({ english: false });
  });
});

describe('privacy per feature', () => {
  it('never goes looser than the app floor', () => {
    expect(strictestPrivacy('any', 'no-log')).toBe('no-log');
    expect(strictestPrivacy('local', 'no-log')).toBe('local');
    expect(strictestPrivacy(undefined)).toBe('any');
    const s = { featurePrivacy: { headline: 'any' as const, notes: 'local' as const } };
    expect(privacyFor(s, 'headline', 'no-log')).toBe('no-log');
    expect(privacyFor(s, 'notes', 'no-log')).toBe('local');
    expect(privacyFor(s, 'other')).toBe('any');
  });
});

describe('download rules', () => {
  const rules = { wifiOnlyAboveMb: 50, maxMb: 300, allowOnPhones: false };
  it('blocks too-large models, phones when off, and large models on cellular', () => {
    expect(checkDownload(400_000_000, rules, {}).allowed).toBe(false);
    expect(checkDownload(10_000_000, rules, { phone: true }).reason).toContain('phones');
    expect(checkDownload(207_000_000, rules, { connectionType: 'cellular' }).reason).toContain('Wi-Fi');
    expect(checkDownload(20_000_000, rules, { connectionType: 'cellular' }).allowed).toBe(true);
    expect(checkDownload(20_000_000, rules, { saveData: true })).toEqual({
      allowed: true,
      warning: 'Data Saver is on.',
    });
  });

  it('reads the browser hints', () => {
    expect(
      readDownloadEnv({
        connection: { saveData: true, type: 'cellular' },
        userAgent: 'Mozilla/5.0 (Linux; Android 15)',
      }),
    ).toEqual({ saveData: true, connectionType: 'cellular', phone: true });
    expect(readDownloadEnv({ userAgentData: { mobile: false }, userAgent: 'iPhone' }).phone).toBe(false);
  });
});
