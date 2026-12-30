// Provider groups and short badges for the settings panel. The try order is sorted by group, so a group is
// always one block in the chain. Users reorder providers only inside a group.

import type { ProviderId } from '@chirag127/oriz-ai';

export type ProviderGroupId = 'free' | 'device' | 'keys' | 'opt-in';

export interface ProviderGroupInfo {
  id: ProviderGroupId;
  label: string;
}

/** Accordion header text per group. */
export const GROUP_LABELS: Readonly<Record<ProviderGroupId, string>> = {
  free: 'Free, no key',
  device: 'On this device',
  keys: 'Your own keys',
  'opt-in': 'Opt-in',
};

/** The groups in their default try order. */
export const PROVIDER_GROUPS: readonly ProviderGroupInfo[] = (['free', 'device', 'keys', 'opt-in'] as const).map(
  (id) => ({ id, label: GROUP_LABELS[id] }),
);

/** localStorage key for the provider groups this viewer left open (a per-viewer convenience, never synced). */
export const OPEN_GROUPS_KEY = 'oz-ai:open-groups';

const GROUP_OF: Record<ProviderId, ProviderGroupId> = {
  g4f: 'free',
  'g4f-oss': 'free',
  'g4f-nvidia': 'free',
  'g4f-groq': 'free',
  'g4f-community': 'free',
  pollinations: 'free',
  grexlabs: 'free',
  'chrome-ai': 'device',
  webllm: 'device',
  ollama: 'device',
  gemini: 'keys',
  openrouter: 'keys',
  groq: 'keys',
  cohere: 'keys',
  anthropic: 'keys',
  custom: 'keys',
  'ai-horde': 'opt-in',
  llm7: 'opt-in',
  puter: 'opt-in',
};

/** Short badges (10 characters or fewer, so they never wrap). The full cost text sits in the row details. */
export const PROVIDER_BADGES: Partial<Record<ProviderId, string>> = {
  grexlabs: 'Free tier',
  'chrome-ai': 'Chrome',
  webllm: '207 MB',
  ollama: 'Opt-in',
  gemini: 'Free key',
  openrouter: '50 a day',
  groq: 'Free key',
  cohere: 'Trial',
  anthropic: 'Paid',
  custom: 'Any',
  'ai-horde': 'Volunteer',
  llm7: 'Hourly',
  puter: 'Account',
};

/** Shown under the "Your own keys" group. Keys sync plainly with the other settings (owner decision ops-key-sync). */
export const KEY_NOTICE = 'Your key is sent only to that provider. It syncs to your own Oriz account when you sign in.';

export const providerGroup = (id: ProviderId): ProviderGroupId => GROUP_OF[id];

/** The group order: with `keysFirst`, the user's own keys come before the free groups. */
export function groupOrder(keysFirst: boolean): ProviderGroupId[] {
  return keysFirst ? ['keys', 'free', 'device', 'opt-in'] : ['free', 'device', 'keys', 'opt-in'];
}

/** Stable-sorts a try order by group, keeping the user's order inside each group. */
export function sortByGroup(order: readonly ProviderId[], keysFirst: boolean): ProviderId[] {
  const rank = new Map(groupOrder(keysFirst).map((g, i) => [g, i]));
  return order
    .map((id, i) => ({ id, i, r: rank.get(GROUP_OF[id]) ?? 99 }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.id);
}
