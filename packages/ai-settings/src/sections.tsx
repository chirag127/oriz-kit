'use client';

import {
  OLLAMA_DEFAULT_URL,
  OLLAMA_NOTICE,
  OLLAMA_ORIGINS_HINT,
  type OllamaProbeResult,
  type Privacy,
  probeOllama,
} from '@chirag127/oz-ai';
import { useId, useRef, useState } from 'react';
import { useAiSettings } from './hooks.js';
import type { AiSettingsStore } from './store.js';

export const inputClass =
  'h-9 w-full min-w-0 rounded-md border bg-background px-3 text-sm outline-none transition-colors hover:border-ring/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 motion-reduce:transition-none';
export const smallButtonClass =
  'inline-flex h-8 items-center justify-center rounded-md border bg-background px-2 text-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none';
export const cardClass = 'space-y-3 rounded-md border p-3';

/** An app feature that uses AI, for the privacy-per-feature list. */
export interface AiFeature {
  /** Stable id, for example `headline` or `alt-text` (letters, digits, `.`, `_`, `-`). */
  id: string;
  label: string;
  /** The strictest level the app requires. The user can only make it stricter. */
  floor?: Privacy;
}

export const PRIVACY_LABELS: Record<Privacy, string> = {
  any: 'Any service',
  'no-log': 'Skip services that may log prompts',
  local: 'Only on this device or computer',
};

const RANK: Record<Privacy, number> = { any: 0, 'no-log': 1, local: 2 };

export function PrivacySection({ store, features }: { store: AiSettingsStore; features: readonly AiFeature[] }) {
  const s = useAiSettings(store);
  const baseId = useId();
  if (!features.length) return null;
  return (
    <section className={cardClass} aria-labelledby={`${baseId}-h`}>
      <h3 id={`${baseId}-h`} className="text-sm font-semibold">
        Privacy per feature
      </h3>
      <ul className="space-y-2">
        {features.map((f) => {
          const floor = f.floor ?? 'any';
          const value = s.featurePrivacy[f.id] ?? floor;
          const id = `${baseId}-${f.id}`;
          return (
            <li key={f.id} className="grid gap-1 sm:grid-cols-[1fr_auto] sm:items-center" data-feature={f.id}>
              <label htmlFor={id} className="text-sm">
                {f.label}
              </label>
              <select
                id={id}
                className={inputClass}
                value={RANK[value] < RANK[floor] ? floor : value}
                onChange={(e) =>
                  store.update({ featurePrivacy: { ...s.featurePrivacy, [f.id]: e.target.value as Privacy } })
                }
              >
                {(Object.keys(PRIVACY_LABELS) as Privacy[]).map((level) => (
                  <option key={level} value={level} disabled={RANK[level] < RANK[floor]}>
                    {PRIVACY_LABELS[level]}
                  </option>
                ))}
              </select>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function DownloadRulesSection({ store }: { store: AiSettingsStore }) {
  const s = useAiSettings(store);
  const id = useId();
  const set = (patch: Partial<typeof s.downloads>) => store.update({ downloads: { ...s.downloads, ...patch } });
  return (
    <section className={cardClass} aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`} className="text-sm font-semibold">
        On-device model downloads
      </h3>
      <p className="text-xs text-muted-foreground">A model downloads only after you tap Download.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`${id}-wifi`} className="text-xs font-medium">
            Wi-Fi only above (MB)
          </label>
          <input
            id={`${id}-wifi`}
            type="number"
            min={0}
            className={inputClass}
            value={s.downloads.wifiOnlyAboveMb}
            onChange={(e) => set({ wifiOnlyAboveMb: Number(e.target.value) })}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-max`} className="text-xs font-medium">
            Largest model (MB)
          </label>
          <input
            id={`${id}-max`}
            type="number"
            min={0}
            className={inputClass}
            value={s.downloads.maxMb}
            onChange={(e) => set({ maxMb: Number(e.target.value) })}
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={s.downloads.allowOnPhones}
          onChange={(e) => set({ allowOnPhones: e.target.checked })}
        />
        Allow model downloads on phones
      </label>
    </section>
  );
}

export interface OllamaCardProps {
  store: AiSettingsStore;
  /** Overrides the probe (tests). */
  probe?: (url?: string) => Promise<OllamaProbeResult>;
}

/** Connects a local Ollama server. Nothing touches localhost until the user presses Connect. */
export function OllamaCard({ store, probe = probeOllama }: OllamaCardProps) {
  const s = useAiSettings(store);
  const id = useId();
  const [state, setState] = useState<'idle' | 'busy' | 'ok' | 'error'>('idle');
  const [result, setResult] = useState<OllamaProbeResult>();

  const connect = async () => {
    setState('busy');
    const res = await probe(s.ollamaUrl || undefined);
    setResult(res);
    setState(res.ok ? 'ok' : 'error');
    if (res.ok) {
      const picked = s.models.ollama;
      store.update({
        enabled: { ...s.enabled, ollama: true },
        ...(!picked && res.models[0] && { models: { ...s.models, ollama: res.models[0] } }),
      });
    }
  };

  return (
    <section className={cardClass} aria-labelledby={`${id}-h`} data-slot="ollama-card">
      <h3 id={`${id}-h`} className="text-sm font-semibold">
        Run AI on this computer (Ollama)
      </h3>
      <p className="text-xs text-muted-foreground">{OLLAMA_NOTICE}</p>
      <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
        <li>
          Install Ollama and pull a small model, for example <code>ollama pull llama3.2:1b</code>.
        </li>
        <li>
          Start it with <code>{OLLAMA_ORIGINS_HINT} ollama serve</code> so this site may call it.
        </li>
        <li>Press Connect. When the browser asks about devices on your local network, choose Allow.</li>
      </ol>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1 space-y-1">
          <label htmlFor={`${id}-url`} className="text-xs font-medium">
            Ollama address
          </label>
          <input
            id={`${id}-url`}
            type="url"
            className={inputClass}
            placeholder={OLLAMA_DEFAULT_URL}
            value={s.ollamaUrl}
            onChange={(e) => store.update({ ollamaUrl: e.target.value })}
          />
        </div>
        <button type="button" className={smallButtonClass} disabled={state === 'busy'} onClick={connect}>
          {state === 'busy' ? 'Connecting...' : 'Connect'}
        </button>
      </div>
      {state === 'ok' && result && (
        <p role="status" className="text-xs">
          Connected. {result.models.length ? `Models: ${result.models.join(', ')}.` : 'No models installed yet.'}
        </p>
      )}
      {state === 'error' && (
        <p role="alert" className="text-xs text-destructive">
          Could not reach Ollama at {result?.url}. Check that it runs with {OLLAMA_ORIGINS_HINT} and that you allowed
          local network access.
        </p>
      )}
    </section>
  );
}

function download(name: string, text: string): void {
  if (typeof URL.createObjectURL !== 'function') return;
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function ImportExportSection({ store }: { store: AiSettingsStore }) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [withKeys, setWithKeys] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      store.importJson(await file.text());
      setMessage({ ok: true, text: 'Settings imported.' });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <section className={cardClass} aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`} className="text-sm font-semibold">
        Import and export
      </h3>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={smallButtonClass}
          onClick={() => download('ai-settings.json', store.exportJson({ includeKeys: withKeys }))}
        >
          Export settings
        </button>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={withKeys} onChange={(e) => setWithKeys(e.target.checked)} />
          Include my keys
        </label>
        <label htmlFor={`${id}-file`} className={`${smallButtonClass} cursor-pointer`}>
          Import settings
        </label>
        <input
          id={`${id}-file`}
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </div>
      {withKeys && (
        <p className="text-xs text-muted-foreground">The file will hold your keys in plain text. Keep it private.</p>
      )}
      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`text-xs ${message.ok ? '' : 'text-destructive'}`}>
          {message.text}
        </p>
      )}
    </section>
  );
}
