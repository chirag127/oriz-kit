import type { AdConsentSnapshot, AdConsentSource } from '../src/flags.js';
export function consentSource(allowed = true, decided = true) {
  let value: AdConsentSnapshot = { revision: 1, decided, choices: { analytics: false, recording: false, advertising: allowed } };
  const listeners = new Set<(snapshot: AdConsentSnapshot) => void>();
  const source: AdConsentSource = { snapshot: () => value, subscribe: listener => { listeners.add(listener); return () => { listeners.delete(listener); }; } };
  return { source, set(allow: boolean, choice = true) { value = { ...value, decided: choice, choices: { ...value.choices, advertising: allow } }; for (const listener of listeners) listener(value); } };
}
