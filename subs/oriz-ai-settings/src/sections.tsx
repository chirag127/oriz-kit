'use client';

import {
  OLLAMA_DEFAULT_URL,
  OLLAMA_NOTICE,
  OLLAMA_ORIGINS_HINT,
  type OllamaProbeResult,
  type Privacy,
  probeOllama,
} from '@chirag127/oriz-ai';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useAiSettings } from './hooks.js';
import type { AiSettingsStore } from './store.js';

// Every control is at least 44 px tall (WCAG 2.5.5) and uses 16 px text, so iOS does not zoom into inputs.
export const inputClass =
  'h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base outline-none transition-colors hover:border-ring/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 motion-reduce:transition-none';
export const smallButtonClass =
  'inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-md border border-input bg-background px-3 text-base transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none';
export const iconButtonClass =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none';
export const cardClass = 'space-y-3 rounded-lg border p-4';
/** Helper and notice text: 14 px with a 1.5 line height. */
export const helpClass = 'text-sm leading-normal text-muted-foreground';
const labelClass = 'text-base font-medium';
const summaryClass =
  'flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-md px-2 py-2 text-base font-medium transition-colors select-none hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 motion-reduce:transition-none [&::-webkit-details-marker]:hidden';

/** A chevron that turns when its `<details>` or button is open. */
export function Chevron({ open }: { open?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 transition-transform duration-150 motion-reduce:transition-none ${open === undefined ? 'group-open:rotate-180' : open ? 'rotate-180' : ''}`}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/** One closed-by-default fold with a 48 px header (an accordion item on a native `<details>`). */
export function Fold({
  title,
  summary,
  children,
  open,
  onToggle,
  className = 'group rounded-lg border',
  ...data
}: {
  title: ReactNode;
  summary?: ReactNode;
  children: ReactNode;
  open?: boolean;
  onToggle?: (open: boolean) => void;
  className?: string;
} & { [key: `data-${string}`]: string | undefined }) {
  return (
    <details className={className} open={open} onToggle={(e) => onToggle?.(e.currentTarget.open)} {...data}>
      <summary className={summaryClass}>
        <span className="min-w-0 flex-1">
          {title}
          {summary && <span className="block text-sm font-normal text-muted-foreground">{summary}</span>}
        </span>
        <Chevron />
      </summary>
      <div className="space-y-3 px-3 pt-1 pb-3">{children}</div>
    </details>
  );
}

export interface SwitchProps {
  checked: boolean;
  onCheckedChange(checked: boolean): void;
  /** The accessible name when no `<label htmlFor>` points at the switch. */
  label?: string;
  id?: string;
  disabled?: boolean;
}

/** An on/off switch (`role="switch"`) with a 44x44 px hit area and a 36x20 px track. */
export function Switch({ checked, onCheckedChange, label, id, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      data-state={checked ? 'on' : 'off'}
      onClick={() => onCheckedChange(!checked)}
      className="group/switch inline-flex size-11 shrink-0 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
    >
      <span
        aria-hidden="true"
        className={`flex h-5 w-9 items-center rounded-full border-2 transition-colors duration-150 motion-reduce:transition-none ${checked ? 'border-primary bg-primary' : 'border-input bg-input'}`}
      >
        <span
          className={`size-4 rounded-full bg-background shadow-sm transition-transform duration-150 motion-reduce:transition-none ${checked ? 'translate-x-4' : 'translate-x-0'}`}
        />
      </span>
    </button>
  );
}

/** A labelled switch row: the label text on the left, the switch on the right. */
export function SwitchField({
  label,
  help,
  checked,
  onCheckedChange,
}: {
  label: string;
  help?: ReactNode;
  checked: boolean;
  onCheckedChange(checked: boolean): void;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className={`${labelClass} cursor-pointer`}>
          {label}
        </label>
        {help && <p className={helpClass}>{help}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm(): void;
  onCancel(): void;
}

/** An alert dialog for a destructive action. Focus starts on Cancel, Tab stays inside, Escape cancels. */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const id = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    returnTo.current = active instanceof HTMLElement ? active : null;
    cancelRef.current?.focus();
    return () => {
      const target = returnTo.current;
      returnTo.current = null;
      if (target?.isConnected) target.focus();
    };
  }, [open]);

  if (!open) return null;
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      (document.activeElement === cancelRef.current ? confirmRef : cancelRef).current?.focus();
    }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        aria-describedby={`${id}-d`}
        onKeyDown={onKeyDown}
        className="w-full max-w-md space-y-4 rounded-lg border bg-background p-6 text-foreground shadow-lg"
      >
        <h2 id={`${id}-t`} className="text-lg font-semibold">
          {title}
        </h2>
        <p id={`${id}-d`} className="text-base text-muted-foreground">
          {description}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <button ref={cancelRef} type="button" className={smallButtonClass} onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={`${smallButtonClass} border-destructive bg-destructive text-white hover:bg-destructive/90 hover:text-white`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** An app feature that uses AI, for the privacy-per-feature list. */
export interface AiFeature {
  /** Stable id, for example `headline` or `alt-text` (letters, digits, `.`, `_`, `-`). */
  id: string;
  label: string;
  /** The strictest level the app requires. The user can only make it stricter. */
  floor?: Privacy;
  /** The app the feature belongs to, for example `Documents` or `Money`. Features are grouped by it. */
  app?: string;
}

export const PRIVACY_LABELS: Record<Privacy, string> = {
  any: 'Any service',
  'no-log': 'Skip services that may log prompts',
  local: 'Only on this device or computer',
};

const RANK: Record<Privacy, number> = { any: 0, 'no-log': 1, local: 2 };
const OTHER_APP = 'Other';
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "6 features, 4 skip services that may log prompts, 1 only on this device". */
export function privacySummary(levels: readonly Privacy[]): string {
  const noLog = levels.filter((l) => l === 'no-log').length;
  const local = levels.filter((l) => l === 'local').length;
  const parts = [plural(levels.length, 'feature', 'features')];
  if (noLog) parts.push(`${noLog} ${noLog === 1 ? 'skips' : 'skip'} services that may log prompts`);
  if (local) parts.push(`${local} only on this device`);
  return parts.join(', ');
}

/** Privacy per feature, one fold per app with a summary line. */
export function PrivacyFields({ store, features }: { store: AiSettingsStore; features: readonly AiFeature[] }) {
  const s = useAiSettings(store);
  const baseId = useId();
  const apps = new Map<string, AiFeature[]>();
  for (const f of features) {
    const app = f.app ?? OTHER_APP;
    apps.set(app, [...(apps.get(app) ?? []), f]);
  }
  const levelOf = (f: AiFeature): Privacy => {
    const floor = f.floor ?? 'any';
    const value = s.featurePrivacy[f.id] ?? floor;
    return RANK[value] < RANK[floor] ? floor : value;
  };
  return (
    <div className="space-y-2">
      <p className={helpClass}>Choose which services each feature may use. An app can require a stricter level.</p>
      {[...apps].map(([app, list]) => (
        <Fold key={app} data-app={app} title={app} summary={privacySummary(list.map(levelOf))}>
          <ul className="space-y-3">
            {list.map((f) => {
              const floor = f.floor ?? 'any';
              const id = `${baseId}-${f.id}`;
              return (
                <li
                  key={f.id}
                  className="grid gap-1 sm:grid-cols-[1fr_minmax(0,18rem)] sm:items-center"
                  data-feature={f.id}
                >
                  <label htmlFor={id} className="text-base">
                    {f.label}
                  </label>
                  <select
                    id={id}
                    className={inputClass}
                    value={levelOf(f)}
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
        </Fold>
      ))}
    </div>
  );
}

export function PrivacySection({ store, features }: { store: AiSettingsStore; features: readonly AiFeature[] }) {
  const id = useId();
  if (!features.length) return null;
  return (
    <section className={cardClass} aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`} className="text-lg font-semibold">
        Privacy per feature
      </h3>
      <PrivacyFields store={store} features={features} />
    </section>
  );
}

export function DownloadRulesFields({ store }: { store: AiSettingsStore }) {
  const s = useAiSettings(store);
  const id = useId();
  const set = (patch: Partial<typeof s.downloads>) => store.update({ downloads: { ...s.downloads, ...patch } });
  return (
    <div className="space-y-3">
      <p className={helpClass}>A model downloads only after you tap Download.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`${id}-wifi`} className={labelClass}>
            Wi-Fi only above (MB)
          </label>
          <input
            id={`${id}-wifi`}
            type="number"
            inputMode="numeric"
            min={0}
            className={`${inputClass} tabular-nums`}
            value={s.downloads.wifiOnlyAboveMb}
            onChange={(e) => set({ wifiOnlyAboveMb: Number(e.target.value) })}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-max`} className={labelClass}>
            Largest model (MB)
          </label>
          <input
            id={`${id}-max`}
            type="number"
            inputMode="numeric"
            min={0}
            className={`${inputClass} tabular-nums`}
            value={s.downloads.maxMb}
            onChange={(e) => set({ maxMb: Number(e.target.value) })}
          />
        </div>
      </div>
      <SwitchField
        label="Allow model downloads on phones"
        checked={s.downloads.allowOnPhones}
        onCheckedChange={(allowOnPhones) => set({ allowOnPhones })}
      />
    </div>
  );
}

export function DownloadRulesSection({ store }: { store: AiSettingsStore }) {
  const id = useId();
  return (
    <section className={cardClass} aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`} className="text-lg font-semibold">
        On-device model downloads
      </h3>
      <DownloadRulesFields store={store} />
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
      <h3 id={`${id}-h`} className="text-lg font-semibold">
        Run AI on this computer (Ollama)
      </h3>
      <p className={helpClass}>{OLLAMA_NOTICE}</p>
      <ol className={`list-decimal space-y-1 pl-5 ${helpClass}`}>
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
          <label htmlFor={`${id}-url`} className={labelClass}>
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
        <p role="status" className="text-sm">
          Connected. {result.models.length ? `Models: ${result.models.join(', ')}.` : 'No models installed yet.'}
        </p>
      )}
      {state === 'error' && (
        <p role="alert" className="text-sm text-destructive">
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

export interface SettingsFileFieldsProps {
  /** The file text to download. `includeKeys` follows the "Include API keys in the file" switch (off by default). */
  exportText(includeKeys: boolean): string;
  /** Applies a chosen file. Throw to show an error. */
  importText(text: string): void | Promise<void>;
  fileName?: string;
  exportLabel?: string;
  importLabel?: string;
  keysLabel?: string;
}

/**
 * Download and load a settings file. Works for any settings: the site's general "Your data" card uses it with
 * its own export and import functions. The file can hold API keys only when the user turns that on.
 */
export function SettingsFileFields({
  exportText,
  importText,
  fileName = 'settings.json',
  exportLabel = 'Download settings file',
  importLabel = 'Choose a settings file',
  keysLabel = 'Include API keys in the file',
}: SettingsFileFieldsProps) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [withKeys, setWithKeys] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      await importText(await file.text());
      setMessage({ ok: true, text: 'Settings imported.' });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-3">
      <SwitchField
        label={keysLabel}
        help={withKeys ? 'The file will hold your keys in plain text. Keep it private.' : undefined}
        checked={withKeys}
        onCheckedChange={setWithKeys}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={smallButtonClass} onClick={() => download(fileName, exportText(withKeys))}>
          {exportLabel}
        </button>
        <label htmlFor={`${id}-file`} className={`${smallButtonClass} cursor-pointer`}>
          {importLabel}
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
      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`text-sm ${message.ok ? '' : 'text-destructive'}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}

/** Import and export of the AI settings as a JSON file. */
export function ImportExportFields({ store }: { store: AiSettingsStore }) {
  return (
    <SettingsFileFields
      fileName="ai-settings.json"
      exportLabel="Export settings"
      importLabel="Import settings"
      exportText={(includeKeys) => store.exportJson({ includeKeys })}
      importText={(text) => store.importJson(text)}
    />
  );
}

export function ImportExportSection({ store }: { store: AiSettingsStore }) {
  const id = useId();
  return (
    <section className={cardClass} aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`} className="text-lg font-semibold">
        Import and export
      </h3>
      <ImportExportFields store={store} />
    </section>
  );
}
