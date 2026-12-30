# @chirag127/oriz-ai-settings

Reusable React AI settings panel, once-per-device AI consent dialog and `<AiAssist>` field-fill button for `@chirag127/oriz-ai`.

MIT licensed. Styled with standard Tailwind / shadcn/ui tokens (`bg-background`, `text-foreground`, `text-muted-foreground`, `bg-primary`, `border`, `ring`).

## Features

- **Provider order**: drag and drop via `@atlaskit/pragmatic-drag-and-drop` (lazy-loaded) plus keyboard Up / Down buttons.
- **Per-provider on/off** and **model picker** (`auto` by default, with a List button that loads live `/models` where CORS allows).
- **Per-tier timeouts and retries**: first-byte wait (seconds) and retry count (0 to 5) under each provider row.
- **Privacy per feature**: let the user choose `any`, `no-log` (skip services that may log prompts) or `local` (device/computer only) per feature, never looser than the app's floor.
- **On-device model download rules**: Wi-Fi-only size threshold, largest model limit, and allow/block on phones. Downloads still require a user tap.
- **Ollama Connect card**: opt-in card for running AI on this computer (`OLLAMA_ORIGINS=https://oriz.in`). Explains the browser's local-network prompt and never touches `localhost` before a Connect click.
- **Provider groups**: Free, no key; On this device; Your own keys; Opt-in. Each group is a fold with "N of M on"; only the first starts open, and each viewer's open groups are remembered (`oz-ai:open-groups`). The try order is sorted by group; users reorder inside a group. A "Try my own keys first" switch (`keysFirst`) moves the own-keys group to the top.
- **One-line rows** (56 px): a drag handle that also moves with the arrow keys (announced in a live region), the name (truncated, never wrapped), a short badge (10 characters or fewer), up and down buttons (inside the details under 640 px), a switch and a details button. The details hold the notice, the full cost, the key, the model and List, timeout and retries, today's usage and the Ollama steps.
- **BYOK key fields**: Gemini, OpenRouter (with PKCE "Connect with OpenRouter" button), Groq, Cohere, Anthropic, and custom OpenAI-compatible URL. The notice (`KEY_NOTICE`) says the key is sent only to that provider and syncs to the user's own account when signed in.
- **Static HTML**: the panel renders fully on the server with the defaults (no loading text); stored values show after hydration. Every control is 44 px, text 16 px, helper text 14 px.
- **Storage and sync**: settings and keys are stored plain in `localStorage` (`oz-ai:settings`, schema 3 with automatic migration from schemas 1 and 2) and synced plain to Firebase through `@chirag127/sync` (`store.connectSync(syncStore)`) when signed in. API keys always sync; there is no opt-out. Only the export file leaves keys out by default.
- **Local usage meter**: counts answers per provider per local day (`oz-ai:usage`).
- **Import and export**: export settings as JSON (keys omitted unless "Include my keys" is checked); importing a file without keys preserves the keys already on the device.
- **Once-per-device AI consent dialog**: shared across every app on the same origin (`oz-ai:consent`).
- **`<AiAssist>` button**: streams an AI answer into the field next to it, asks for consent once per device, and supports `privacy="no-log"` or `privacy="local"`.
- **Reset**: restores default order, switches, models, timeouts, retries and rules, and clears keys and usage counts after confirmation.

## Install

```sh
pnpm add @chirag127/oriz-ai-settings @chirag127/oriz-ai
```

## Usage

```tsx
'use client';

import {
  AiAssist,
  AiSettingsPanel,
  createAiSettingsStore,
  createSettingsClient,
  privacyFor,
} from '@chirag127/oriz-ai-settings';
import { useMemo, useState } from 'react';

const FEATURES = [
  { id: 'headline', label: 'Headline ideas' },
  { id: 'notes', label: 'Private notes', floor: 'no-log' as const },
];

export function SettingsAndAssist() {
  const store = useMemo(() => createAiSettingsStore(), []);
  const client = useMemo(() => createSettingsClient(store), [store]);
  const [headline, setHeadline] = useState('');

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <input value={headline} onChange={(e) => setHeadline(e.target.value)} />
        <AiAssist
          client={client}
          instruction="Suggest a short headline for this draft."
          value={headline}
          onFill={setHeadline}
          privacy={privacyFor(store.get(), 'headline')}
        />
      </div>

      <AiSettingsPanel
        store={store}
        features={FEATURES}
        openRouterCallbackUrl="https://oriz.in/settings/"
        webLLM={() => import('@mlc-ai/web-llm')}
      />
    </div>
  );
}
```

### Syncing when signed in

Pass any `SyncStore` from `@chirag127/sync` (Firestore doc store under `users/{uid}`):

```ts
const stopSync = store.connectSync(syncStore);
```

The newer `updatedAt` timestamp wins.

### OpenRouter PKCE callback

On your settings page mount, call `finishOpenRouterConnect()` from `@chirag127/oriz-ai` and save the returned key:

```ts
import { finishOpenRouterConnect } from '@chirag127/oriz-ai';

const key = await finishOpenRouterConnect();
if (key) store.update({ keys: { ...store.get().keys, openrouter: key } });
```

## License

MIT
