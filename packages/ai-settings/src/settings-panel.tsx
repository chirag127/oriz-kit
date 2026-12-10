'use client';

import {
  BYOK_KEY_NOTICE,
  downloadAdvice,
  isByokId,
  isEnabled,
  PROVIDERS,
  type ProviderId,
  type ProviderInfo,
  providerInfo,
  startOpenRouterConnect,
  WEBLLM_DEFAULT_MODEL,
  type WebLLMModule,
} from '@chirag127/oz-ai';
import { useEffect, useId, useRef, useState } from 'react';
import { useAiConsent, useAiSettings } from './hooks.js';
import { type AiSettingsStore, DAILY_LIMITS, moveBy, moveTo } from './store.js';

/** WebLLM smallest model download, in bytes (sum of the Hugging Face files, 2026-12-11). */
export const WEBLLM_DEFAULT_BYTES = 207_242_960;

export interface AiSettingsPanelProps {
  store: AiSettingsStore;
  /** Show hidden providers (Puter.js). Default false. */
  showHidden?: boolean;
  /** Where OpenRouter sends the user back after Connect. Without it the Connect button is not shown. */
  openRouterCallbackUrl?: string;
  /** Loader for WebLLM, for example `() => import('@mlc-ai/web-llm')`. Enables the Download button. */
  webLLM?: () => Promise<WebLLMModule>;
  className?: string;
}

const input =
  'h-9 w-full min-w-0 rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50';
const smallButton =
  'inline-flex h-8 items-center justify-center rounded-md border bg-background px-2 text-sm hover:bg-accent disabled:opacity-40';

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

interface RowProps {
  info: ProviderInfo;
  index: number;
  count: number;
  store: AiSettingsStore;
  visible: ReadonlySet<ProviderId>;
  usage: number;
  openRouterCallbackUrl?: string;
  webLLM?: () => Promise<WebLLMModule>;
}

function ProviderRow({ info, index, count, store, visible, usage, openRouterCallbackUrl, webLLM }: RowProps) {
  const s = useAiSettings(store);
  const rowRef = useRef<HTMLLIElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  const keyId = useId();
  const modelId = useId();
  const listId = useId();
  const on = isEnabled(info.id, s.enabled);
  const over = useRowDnd(rowRef, handleRef, info.id, (from, to) => store.update({ order: moveTo(s.order, from, to) }));
  const move = (delta: -1 | 1) => store.update({ order: moveBy(s.order, info.id, delta, visible) });
  const limit = DAILY_LIMITS[info.id];
  const byok = isByokId(info.id) ? info.id : undefined;

  return (
    <li
      ref={rowRef}
      data-provider={info.id}
      className={`space-y-2 rounded-md border p-3 ${over ? 'ring-2 ring-ring' : ''} ${on ? '' : 'opacity-70'}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          ref={handleRef}
          type="button"
          aria-label={`Drag ${info.label}`}
          className="cursor-grab px-1 text-muted-foreground"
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
          className={smallButton}
          aria-label={`Move ${info.label} up`}
          disabled={index === 0}
          onClick={() => move(-1)}
        >
          ↑
        </button>
        <button
          type="button"
          className={smallButton}
          aria-label={`Move ${info.label} down`}
          disabled={index === count - 1}
          onClick={() => move(1)}
        >
          ↓
        </button>
      </div>
      {info.notice && <p className="text-xs text-muted-foreground">{info.notice}</p>}
      {byok && (
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor={keyId} className="text-xs font-medium">
              API key
            </label>
            <input
              id={keyId}
              type="password"
              autoComplete="off"
              spellCheck={false}
              className={input}
              value={s.keys[byok] ?? ''}
              placeholder={info.keyUrl ? 'Paste your key' : 'Key'}
              onChange={(e) => store.update({ keys: { ...s.keys, [byok]: e.target.value } })}
            />
            {info.keyUrl && (
              <a href={info.keyUrl} target="_blank" rel="noreferrer" className="text-xs underline">
                Get a key
              </a>
            )}
          </div>
          <div className="space-y-1">
            <label htmlFor={modelId} className="text-xs font-medium">
              Model
            </label>
            <input
              id={modelId}
              className={input}
              list={info.models?.length ? listId : undefined}
              value={s.models[info.id] ?? ''}
              placeholder={info.defaultModel ?? 'model id'}
              onChange={(e) => store.update({ models: { ...s.models, [info.id]: e.target.value } })}
            />
            {info.models?.length ? (
              <datalist id={listId}>
                {info.models.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            ) : null}
          </div>
          {byok === 'custom' && (
            <div className="space-y-1 sm:col-span-2">
              <label htmlFor={`${keyId}-url`} className="text-xs font-medium">
                Base URL (OpenAI-compatible)
              </label>
              <input
                id={`${keyId}-url`}
                type="url"
                className={input}
                value={s.customUrl}
                placeholder="https://api.example.com/v1"
                onChange={(e) => store.update({ customUrl: e.target.value })}
              />
            </div>
          )}
          {byok === 'openrouter' && openRouterCallbackUrl && (
            <button
              type="button"
              className={smallButton}
              onClick={async () => window.location.assign(await startOpenRouterConnect(openRouterCallbackUrl))}
            >
              Connect with OpenRouter
            </button>
          )}
        </div>
      )}
      {info.id === 'webllm' && webLLM && <WebLLMDownload store={store} webLLM={webLLM} />}
    </li>
  );
}

function WebLLMDownload({ store, webLLM }: { store: AiSettingsStore; webLLM: () => Promise<WebLLMModule> }) {
  const s = useAiSettings(store);
  const model = s.models.webllm || WEBLLM_DEFAULT_MODEL;
  const [state, setState] = useState<'unknown' | 'missing' | 'loading' | 'ready' | 'error'>('unknown');
  const [progress, setProgress] = useState(0);
  const advice = downloadAdvice(WEBLLM_DEFAULT_BYTES);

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
      {advice.warning && <p className="text-xs text-muted-foreground">{advice.warning}</p>}
      <button type="button" className={smallButton} disabled={state === 'loading'} onClick={download}>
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

/** The AI settings panel: provider order, on/off, keys, models, usage, consent and reset. */
export function AiSettingsPanel({
  store,
  showHidden = false,
  openRouterCallbackUrl,
  webLLM,
  className = 'space-y-4',
}: AiSettingsPanelProps) {
  const s = useAiSettings(store);
  const consent = useAiConsent(store.storage);
  const shown = s.order.map(providerInfo).filter((p) => showHidden || !p.hidden);
  const visible = new Set(shown.map((p) => p.id));
  const usage = store.usageOn();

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
          />
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>
          AI consent on this device:{' '}
          <strong>{consent.granted === undefined ? 'not asked yet' : consent.granted ? 'allowed' : 'declined'}</strong>
        </span>
        {consent.granted !== undefined && (
          <button type="button" className={smallButton} onClick={consent.reset}>
            Ask again
          </button>
        )}
        <button
          type="button"
          className={`${smallButton} ml-auto`}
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
