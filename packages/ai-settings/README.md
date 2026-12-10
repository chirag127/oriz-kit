# @chirag127/ai-settings

Reusable React AI settings panel, once-per-device AI consent dialog and `<AiAssist>` field-fill button for `@chirag127/oz-ai`.

MIT licensed. Styled with standard Tailwind / shadcn/ui tokens (`bg-background`, `text-foreground`, `text-muted-foreground`, `bg-primary`, `border`, `ring`).

## Features

- **Provider order**: drag and drop via `@atlaskit/pragmatic-drag-and-drop` (lazy-loaded) plus keyboard Up / Down buttons.
- **Per-provider on/off** and **model picker** (with suggested defaults and free-text model ids).
- **BYOK key fields**: Gemini, OpenRouter (with PKCE "Connect with OpenRouter" button), Groq, Cohere, Anthropic, and custom OpenAI-compatible URL. Shows a short notice that the key stays on this device and is sent only to that provider.
- **Storage and sync**: settings and keys are stored plain in `localStorage` (`oz-ai:settings`) and synced plain to Firebase through `@chirag127/sync` (`store.connectSync(syncStore)`) when signed in.
- **Local usage meter**: counts answers per provider per local day (`oz-ai:usage`).
- **Once-per-device AI consent dialog**: shared across every app on the same origin (`oz-ai:consent`).
- **`<AiAssist>` button**: streams an AI answer into the field next to it, asks for consent once per device, and supports `privacy="local"` for personal-data fields.
- **Reset**: restores default order, switches and models, and clears keys and usage counts after confirmation.

## Install

```sh
pnpm add @chirag127/ai-settings @chirag127/oz-ai
```

## Usage

```tsx
'use client';

import {
  AiAssist,
  AiSettingsPanel,
  createAiSettingsStore,
  createSettingsClient,
} from '@chirag127/ai-settings';
import { useMemo, useState } from 'react';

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
        />
      </div>

      <AiSettingsPanel
        store={store}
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

On your settings page mount, call `finishOpenRouterConnect()` from `@chirag127/oz-ai` and save the returned key:

```ts
import { finishOpenRouterConnect } from '@chirag127/oz-ai';

const key = await finishOpenRouterConnect();
if (key) store.update({ keys: { ...store.get().keys, openrouter: key } });
```

## License

MIT
