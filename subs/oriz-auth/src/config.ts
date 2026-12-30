// Reads the Firebase web config from PUBLIC_FIREBASE_* variables (NEXT_PUBLIC_FIREBASE_* also accepted).
// Next.js inlines only literal `process.env.X` reads, so the app passes the values in explicitly.
import type { FirebaseConfig } from './index.js';

export type EnvRecord = Readonly<Record<string, string | undefined>>;

const KEYS = {
  apiKey: 'API_KEY',
  authDomain: 'AUTH_DOMAIN',
  projectId: 'PROJECT_ID',
  appId: 'APP_ID',
  storageBucket: 'STORAGE_BUCKET',
  messagingSenderId: 'MESSAGING_SENDER_ID',
} as const;

const REQUIRED = ['apiKey', 'authDomain', 'projectId'] as const;

function pick(env: EnvRecord, suffix: string): string | undefined {
  const value = env[`PUBLIC_FIREBASE_${suffix}`]?.trim() || env[`NEXT_PUBLIC_FIREBASE_${suffix}`]?.trim();
  return value || undefined;
}

/**
 * Returns the Firebase config, or `null` when no Firebase variable is set (a site without sign-in).
 * Throws when the config is only partly set, so a broken deploy fails at build time instead of at sign-in.
 */
export function firebaseConfigFromEnv(env: EnvRecord): FirebaseConfig | null {
  const config: Record<string, string> = {};
  for (const [field, suffix] of Object.entries(KEYS)) {
    const value = pick(env, suffix);
    if (value) config[field] = value;
  }
  if (Object.keys(config).length === 0) return null;
  const missing = REQUIRED.filter((field) => !config[field]).map((field) => `PUBLIC_FIREBASE_${KEYS[field]}`);
  if (missing.length > 0) throw new Error(`Firebase config is missing ${missing.join(', ')}`);
  return config as FirebaseConfig;
}
