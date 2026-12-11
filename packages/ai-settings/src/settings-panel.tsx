'use client';

import {
  BYOK_KEY_NOTICE,
  downloadAdvice,
  fetchProviderModels,
  isByokId,
  isEnabled,
  PROVIDERS,
  type ProviderId,
  type ProviderInfo,
  providerInfo,
  startOpenRouterConnect,
  TTFB_MS,
  WEBLLM_DEFAULT_MODEL,
  type WebLLMModule,
} from '@chirag127/oz-ai';
import { useEffect, useId, useRef, useState } from 'react';
import { useAiConsent, useAiSettings, useHydrated } from './hooks.js';
import {
  type AiFeature,
  DownloadRulesSection,
  ImportExportSection,
  inputClass,
  OllamaCard,
  type OllamaCardProps,
  PrivacySection,
  smallButtonClass,
} from './sections.js';
import { type AiSettingsStore, checkDownload, DAILY_LIMITS, moveBy, moveTo } from './store.js';

/** WebLLM smallest model download, in bytes (sum of the Hugging Face files, 2026-12-11). */
export const WEBLLM_DEFAULT_BYTES = 207_242_960;

const NO_USAGE: Partial<Record<ProviderId, number>> = {};
const SERVER_NETWORK = { saveData: false, effectiveType: undefined, slow: false } as const;

export interface AiSettingsPanelProps {
  store: AiSettingsStore;
  /** Show hidden providers (Puter.js). Default false. */
  showHidden?: boolean;
  /** Where OpenRouter sends the user back after Connect. Without it the Connect button is not shown. */
  openRouterCallbackUrl?: string;
  /** Loader for WebLLM, for example `() => import('@mlc-ai/web-llm')`. Enables the Download button. */
  webLLM?: () => Promise<WebLLMModule>;
  /** The app's AI features, for the privacy-per-feature list. Empty hides that section. */
  features?: readonly AiFeature[];
  /** Show the Ollama Connect card. Default true (it never touches localhost before a click). */
  showOllama?: boolean;
  /** Overrides the Ollama probe and the model list fetch (tests). */
  probeOllama?: OllamaCardProps['probe'];
  loadModels?: typeof fetchProviderModels;
  className?: string;
}

type DndModule = typeof import('@atlaskit/pragmatic-drag-and-drop/element/adapter');

/** Drag-and-drop for one row with pragmatic-drag-and-drop, loaded on demand so it stays out of the first bundle. */
function useRowDnd(
  rowRef: React.RefObject<HTMLLIElement | null>,
  handleRef: React.RefObject<HTMLButtonElement | null>,
  id: ProviderId,
  onDrop: (source: ProviderId, target: ProviderId) => void,
) {
  const [over, setOver] = useState(false);
  const dropRef = useRef(onDrop);
  dropRef.current = onDrop;
  useEffect(() => {
    const element = rowRef.current;
    const dragHandle = handleRef.current;
    if (!element || !dragHandle || typeof window === 'undefined') return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    void (import('@atlaskit/pragmatic-drag-and-drop/element/adapter') as Promise<DndModule>)
      .then(({ draggable, dropTargetForElements }) => {
        if (cancelled) return;
        const a = draggable({ element, dragHandle, getInitialData: () => ({ providerId: id }) });
        const b = dropTargetForElements({
          element,
          getData: () => ({ providerId: id }),
          canDrop: ({ source }) => source.data.providerId !== id,
          onDragEnter: () => setOver(true),
          onDragLeave: () => setOver(false),
          onDrop: ({ source }) => {
            setOver(false);
            const from = source.data.providerId;
            if (typeof from === 'string') dropRef.current(from as ProviderId, id);
          },
        });
        cleanup = () => {
          a();
          b();
        };
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [rowRef, handleRef, id]);
  return over;
}

/** Providers with a model the user can pick. Chrome built-in AI has one fixed model. */
const hasModelPicker = (info: ProviderInfo) => info.id !== 'chrome-ai';

function ModelField({
  info,
  store,
  loadModels,
}: {
  info: ProviderInfo;
  store: AiSettingsStore;
  loadModels: typeof fetchProviderModels;
}) {
  const s = useAiSettings(store);
  const id = useId();
  const [list, setList] = useState<string[]>(() => info.models ?? []);
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const byok = isByokId(info.id) ? info.id : undefined;

  const load = async () => {
    setState('busy');
    const ids = await loadModels(info.id, {
      key: byok ? s.keys[byok] : undefined,
      customUrl: s.customUrl,
      ollamaUrl: s.ollamaUrl || undefined,
    });
    setList(ids);
    setState('done');
  };

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-xs font-medium">
        Model
      </label>
      <div className="flex gap-1">
        <input
          id={id}
          className={inputClass}
          list={`${id}-list`}
          value={s.models[info.id] ?? ''}
          placeholder={info.defaultModel ? `auto (${info.defaultModel})` : 'auto'}
          onChange={(e) => store.update({ models: { ...s.models, [info.id]: e.target.value } })}
        />
        {info.id !== 'webllm' && info.id !== 'puter' && (
          <button
            type="button"
            className={smallButtonClass}
            disabled={state === 'busy'}
            title="Load the list of models"
            onClick={load}
          >
            {state === 'busy' ? '...' : 'List'}
            <span className="sr-only">{` models for ${info.label}`}</span>
          </button>
        )}
      </div>
      <datalist id={`${id}-list`}>
        <option value="auto" />
        {list.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      {state === 'done' && <p className="text-xs text-muted-foreground">{list.length} models found.</p>}
    </div>
  );
}

function AdvancedFields({ info, store }: { info: ProviderInfo; store: AiSettingsStore }) {
  const s = useAiSettings(store);
  const id = useId();
  const defaultSec = Math.round((info.timeoutMs ?? TTFB_MS) / 1000);
  const timeout = s.timeouts[info.id];
  const retries = s.retries[info.id];
  return (
    <details className="text-xs">
      <summary className="cursor-pointer select-none text-muted-foreground transition-colors hover:text-foreground">
        Timeout and retries
      </summary>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`${id}-t`} className="font-medium">
            Wait for a first answer (seconds)
          </label>
          <input
            id={`${id}-t`}
            type="number"
            min={1}
            max={300}
            className={inputClass}
            placeholder={String(defaultSec)}
            value={timeout ? Math.round(timeout / 1000) : ''}
            onChange={(e) => {
              const sec = Number(e.target.value);
              const next = { ...s.timeouts };
              if (e.target.value && sec > 0) next[info.id] = sec * 1000;
              else delete next[info.id];
              store.update({ timeouts: next });
            }}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-r`} className="font-medium">
            Retries
          </label>
          <input
            id={`${id}-r`}
            type="number"
            min={0}
            max={5}
            className={inputClass}
            placeholder="1"
            value={retries ?? ''}
            onChange={(e) => {
              const next = { ...s.retries };
              if (e.target.value === '') delete next[info.id];
              else next[info.id] = Number(e.target.value);
              store.update({ retries: next });
            }}
          />
        </div>
      </div>
    </details>
  );
}

interface RowProps {
  info: ProviderInfo;
  index: number;
  count: number;
  store: AiSettingsStore;
  visible: ReadonlySet<ProviderId>;
  usage: number;
  openRouterCallbackUrl?: string;
  webLLM?: () => Promise<WebLLMModule>;
  loadModels: typeof fetchProviderModels;
}

function ProviderRow({
  info,
  index,
  count,
  store,
  visible,
  usage,
  openRouterCallbackUrl,
  webLLM,
  loadModels,
}: RowProps) {
  const s = useAiSettings(store);
  const rowRef = useRef<HTMLLIElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  const keyId = useId();
  const on = isEnabled(info.id, s.enabled);
  const over = useRowDnd(rowRef, handleRef, info.id, (from, to) => store.update({ order: moveTo(s.order, from, to) }));
  const move = (delta: -1 | 1) => store.update({ order: moveBy(s.order, info.id, delta, visible) });
  const limit = DAILY_LIMITS[info.id];
  const byok = isByokId(info.id) ? info.id : undefined;

  return (
    <li
      ref={rowRef}
      data-provider={info.id}
      className={`space-y-2 rounded-md border p-3 transition-[box-shadow,opacity,background-color] duration-150 hover:bg-accent/40 motion-reduce:transition-none ${over ? 'ring-2 ring-ring' : ''} ${on ? '' : 'opacity-70'}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          ref={handleRef}
          type="button"
          aria-label={`Drag ${info.label}`}
          title="Drag to reorder"
          className="cursor-grab rounded px-1 text-muted-foreground transition-colors hover:text-foreground active:cursor-grabbing"
        >
          ⠿
        </button>
        <label className="flex min-w-0 flex-1 items-center gap-2">
          <input
            type="checkbox"
            checked={on}
            onChange={(e) => store.update({ enabled: { ...s.enabled, [info.id]: e.target.checked } })}
          />
          <span className="font-medium">{info.label}</span>
          <span className="text-xs text-muted-foreground">{info.cost}</span>
        </label>
        <span className="text-xs text-muted-foreground" data-usage>
          {limit ? `${usage} of ${limit} today` : `${usage} today`}
        </span>
        <button
          type="button"
          className={smallButtonClass}
          aria-label={`Move ${info.label} up`}
          title="Move up"
          disabled={index === 0}
          onClick={() => move(-1)}
        >
          ↑
        </button>
        <button
          type="button"
          className={smallButtonClass}
          aria-label={`Move ${info.label} down`}
          title="Move down"
          disabled={index === count - 1}
          onClick={() => move(1)}
        >
          ↓
        </button>
      </div>
      {info.notice && <p className="text-xs text-muted-foreground">{info.notice}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {byok && (
          <div className="space-y-1">
            <label htmlFor={keyId} className="text-xs font-medium">
              API key
            </label>
            <input
              id={keyId}
              type="password"
              autoComplete="off"
              spellCheck={false}
              className={inputClass}
              value={s.keys[byok] ?? ''}
              placeholder={info.keyUrl ? 'Paste your key' : 'Key'}
              onChange={(e) => store.update({ keys: { ...s.keys, [byok]: e.target.value } })}
            />
            {info.keyUrl && (
              <a href={info.keyUrl} target="_blank" rel="noreferrer" className="text-xs underline hover:no-underline">
                Get a key
              </a>
            )}
          </div>
        )}
        {hasModelPicker(info) && <ModelField info={info} store={store} loadModels={loadModels} />}
        {byok === 'custom' && (
          <div className="space-y-1 sm:col-span-2">
            <label htmlFor={`${keyId}-url`} className="text-xs font-medium">
              Base URL (OpenAI-compatible)
            </label>
            <input
              id={`${keyId}-url`}
              type="url"
              className={inputClass}
              value={s.customUrl}
              placeholder="https://api.example.com/v1"
              onChange={(e) => store.update({ customUrl: e.target.value })}
            />
          </div>
        )}
        {byok === 'openrouter' && openRouterCallbackUrl && (
          <button
            type="button"
            className={smallButtonClass}
            onClick={async () => window.location.assign(await startOpenRouterConnect(openRouterCallbackUrl))}
          >
            Connect with OpenRouter
          </button>
        )}
      </div>
      {info.id === 'webllm' && webLLM && <WebLLMDownload store={store} webLLM={webLLM} />}
      <AdvancedFields info={info} store={store} />
    </li>
  );
}

function WebLLMDownload({ store, webLLM }: { store: AiSettingsStore; webLLM: () => Promise<WebLLMModule> }) {
  const s = useAiSettings(store);
  const model = s.models.webllm && s.models.webllm !== 'auto' ? s.models.webllm : WEBLLM_DEFAULT_MODEL;
  const [state, setState] = useState<'unknown' | 'missing' | 'loading' | 'ready' | 'error'>('unknown');
  const [progress, setProgress] = useState(0);
  // navigator differs between the server and the device: read it only after hydration.
  const hydrated = useHydrated();
  const advice = downloadAdvice(WEBLLM_DEFAULT_BYTES, hydrated ? undefined : SERVER_NETWORK);
  const rule = checkDownload(WEBLLM_DEFAULT_BYTES, s.downloads, hydrated ? undefined : {});

  useEffect(() => {
    let live = true;
    // Checking the cache loads the WebLLM library only when the user opens settings with WebLLM shown.
    void webLLM()
      .then((m) => m.hasModelInCache?.(model) ?? false)
      .then((cached) => live && setState(cached ? 'ready' : 'missing'))
      .catch(() => live && setState('missing'));
    return () => {
      live = false;
    };
  }, [webLLM, model]);

  const download = async () => {
    setState('loading');
    try {
      const mod = await webLLM();
      await mod.CreateMLCEngine(model, { initProgressCallback: (r) => setProgress(r.progress) });
      setState('ready');
    } catch {
      setState('error');
    }
  };

  if (state === 'ready') return <p className="text-xs text-muted-foreground">The model is on this device.</p>;
  return (
    <div className="space-y-1">
      {(rule.reason ?? rule.warning ?? advice.warning) && (
        <p className="text-xs text-muted-foreground">{rule.reason ?? rule.warning ?? advice.warning}</p>
      )}
      <button
        type="button"
        className={smallButtonClass}
        disabled={state === 'loading' || !rule.allowed}
        onClick={download}
      >
        {state === 'loading' ? `Downloading ${Math.round(progress * 100)}%` : `Download model (${advice.size})`}
      </button>
      {state === 'error' && (
        <p role="alert" className="text-xs text-destructive">
          The download failed. This device may not support WebGPU.
        </p>
      )}
    </div>
  );
}

/**
 * The AI settings panel: provider order, on/off, keys, models (live lists), timeouts and retries per tier,
 * privacy per feature, download rules, Ollama Connect, usage, consent, import, export and reset.
 */
export function AiSettingsPanel({
  store,
  showHidden = false,
  openRouterCallbackUrl,
  webLLM,
  features = [],
  showOllama = true,
  probeOllama,
  loadModels = fetchProviderModels,
  className = 'space-y-4',
}: AiSettingsPanelProps) {
  const s = useAiSettings(store);
  const consent = useAiConsent(store.storage);
  const shown = s.order.map(providerInfo).filter((p) => showHidden || !p.hidden);
  const visible = new Set(shown.map((p) => p.id));
  // Usage lives in localStorage: read it only after hydration so the static HTML matches the first render.
  const hydrated = useHydrated();
  const usage = hydrated ? store.usageOn() : NO_USAGE;

  return (
    <section className={className} aria-label="AI settings">
      <p className="text-sm text-muted-foreground">
        AI tries these services from the top. Drag a row or use the arrows to change the order. {BYOK_KEY_NOTICE}
      </p>
      <ol className="space-y-2">
        {shown.map((info, i) => (
          <ProviderRow
            key={info.id}
            info={info}
            index={i}
            count={shown.length}
            store={store}
            visible={visible}
            usage={usage[info.id] ?? 0}
            openRouterCallbackUrl={openRouterCallbackUrl}
            webLLM={webLLM}
            loadModels={loadModels}
          />
        ))}
      </ol>
      {showOllama && <OllamaCard store={store} probe={probeOllama} />}
      <PrivacySection store={store} features={features} />
      <DownloadRulesSection store={store} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={s.english} onChange={(e) => store.update({ english: e.target.checked })} />
        Ask AI to answer in English
      </label>
      <ImportExportSection store={store} />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>
          AI consent on this device:{' '}
          <strong>{consent.granted === undefined ? 'not asked yet' : consent.granted ? 'allowed' : 'declined'}</strong>
        </span>
        {consent.granted !== undefined && (
          <button type="button" className={smallButtonClass} onClick={consent.reset}>
            Ask again
          </button>
        )}
        <button
          type="button"
          className={`${smallButtonClass} ml-auto`}
          onClick={() => {
            if (window.confirm('Reset AI settings? Your keys on this device will be removed.')) store.reset();
          }}
        >
          Reset AI settings
        </button>
      </div>
    </section>
  );
}

/** Every provider id the panel can show, for apps that build their own UI. */
export const PANEL_PROVIDERS = PROVIDERS.map((p) => p.id);
