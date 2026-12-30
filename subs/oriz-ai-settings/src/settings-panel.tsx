'use client';

import {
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
} from '@chirag127/oriz-ai';
import { useEffect, useId, useRef, useState } from 'react';
import {
  GROUP_LABELS,
  groupOrder,
  KEY_NOTICE,
  OPEN_GROUPS_KEY,
  PROVIDER_BADGES,
  type ProviderGroupId,
  providerGroup,
} from './groups.js';
import { useAiConsent, useAiSettings, useHydrated } from './hooks.js';
import {
  type AiFeature,
  Chevron,
  ConfirmDialog,
  DownloadRulesFields,
  Fold,
  helpClass,
  ImportExportFields,
  iconButtonClass,
  inputClass,
  OllamaCard,
  type OllamaCardProps,
  PrivacyFields,
  Switch,
  SwitchField,
  smallButtonClass,
} from './sections.js';
import { type AiSettingsStore, checkDownload, DAILY_LIMITS, moveBy, moveTo } from './store.js';

/** WebLLM smallest model download, in bytes (sum of the Hugging Face files, 2026-12-11). */
export const WEBLLM_DEFAULT_BYTES = 207_242_960;

const NO_USAGE: Partial<Record<ProviderId, number>> = {};
const SERVER_NETWORK = { saveData: false, effectiveType: undefined, slow: false } as const;
const DEFAULT_OPEN: readonly ProviderGroupId[] = ['free'];
const labelClass = 'text-base font-medium';

export interface AiSettingsPanelProps {
  store: AiSettingsStore;
  /** Show hidden providers (Puter.js). Default false. */
  showHidden?: boolean;
  /** Where OpenRouter sends the user back after Connect. Without it the Connect button is not shown. */
  openRouterCallbackUrl?: string;
  /** Loader for WebLLM, for example `() => import('@mlc-ai/web-llm')`. Enables the Download button. */
  webLLM?: () => Promise<WebLLMModule>;
  /** The app's AI features, for the privacy-per-feature list. Empty hides that part. */
  features?: readonly AiFeature[];
  /** Show the Ollama Connect steps in the Ollama row details. Default true (no localhost call before a click). */
  showOllama?: boolean;
  /** Show the AI settings file import and export under "More AI settings". Default true. */
  showImportExport?: boolean;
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
          // Rows move only inside their own group.
          canDrop: ({ source }) => {
            const from = source.data.providerId;
            return typeof from === 'string' && from !== id && providerGroup(from as ProviderId) === providerGroup(id);
          },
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
      <label htmlFor={id} className={labelClass}>
        Model
      </label>
      <div className="flex gap-2">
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
      {state === 'done' && <p className={helpClass}>{list.length} models found.</p>}
    </div>
  );
}

function TimeoutFields({ info, store }: { info: ProviderInfo; store: AiSettingsStore }) {
  const s = useAiSettings(store);
  const id = useId();
  const defaultSec = Math.round((info.timeoutMs ?? TTFB_MS) / 1000);
  const timeout = s.timeouts[info.id];
  const retries = s.retries[info.id];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1">
        <label htmlFor={`${id}-t`} className={labelClass}>
          Wait for a first answer (seconds)
        </label>
        <input
          id={`${id}-t`}
          type="number"
          inputMode="numeric"
          data-field="timeout"
          min={1}
          max={300}
          className={`${inputClass} tabular-nums`}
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
        <label htmlFor={`${id}-r`} className={labelClass}>
          Retries
        </label>
        <input
          id={`${id}-r`}
          type="number"
          inputMode="numeric"
          data-field="retries"
          min={0}
          max={5}
          className={`${inputClass} tabular-nums`}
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
  );
}

const ArrowIcon = ({ up }: { up?: boolean }) => (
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
  >
    <path d={up ? 'm18 15-6-6-6 6' : 'm6 9 6 6 6-6'} />
  </svg>
);

const GripIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
    {[5, 12, 19].flatMap((y) => [9, 15].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" />))}
  </svg>
);

interface RowProps {
  info: ProviderInfo;
  index: number;
  count: number;
  store: AiSettingsStore;
  groupIds: ReadonlySet<ProviderId>;
  usage: number;
  showOllama: boolean;
  probeOllama?: OllamaCardProps['probe'];
  openRouterCallbackUrl?: string;
  webLLM?: () => Promise<WebLLMModule>;
  loadModels: typeof fetchProviderModels;
  announce(text: string): void;
}

/** One provider: a 56 px line (handle, name, badge, arrows, switch, details button) and closed details. */
function ProviderRow({
  info,
  index,
  count,
  store,
  groupIds,
  usage,
  showOllama,
  probeOllama,
  openRouterCallbackUrl,
  webLLM,
  loadModels,
  announce,
}: RowProps) {
  const s = useAiSettings(store);
  const rowRef = useRef<HTMLLIElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  const keyId = useId();
  const panelId = `${keyId}-details`;
  const [open, setOpen] = useState(false);
  const on = isEnabled(info.id, s.enabled);
  const limit = DAILY_LIMITS[info.id];
  const byok = isByokId(info.id) ? info.id : undefined;
  const badge = PROVIDER_BADGES[info.id];

  const placeOf = (order: readonly ProviderId[]) => order.filter((id) => groupIds.has(id)).indexOf(info.id) + 1;
  const commit = (order: ProviderId[], focus: boolean) => {
    store.update({ order });
    const at = placeOf(store.get().order);
    announce(`Moved ${info.label} to place ${at} of ${count}.`);
    // Reordering moves DOM nodes, which can drop focus: put it back on the handle.
    if (focus) setTimeout(() => handleRef.current?.focus(), 0);
  };
  const move = (delta: -1 | 1, focus = false) => {
    const next = moveBy(s.order, info.id, delta, groupIds);
    if (next.indexOf(info.id) !== s.order.indexOf(info.id)) commit(next, focus);
  };
  const over = useRowDnd(rowRef, handleRef, info.id, (from, to) => {
    store.update({ order: moveTo(s.order, from, to) });
    const moved = providerInfo(from);
    const at = store
      .get()
      .order.filter((id) => groupIds.has(id))
      .indexOf(from);
    announce(`Moved ${moved.label} to place ${at + 1} of ${count}.`);
  });

  const arrows = (text: boolean) => (
    <>
      <button
        type="button"
        className={text ? smallButtonClass : iconButtonClass}
        aria-label={text ? undefined : `Move ${info.label} up`}
        title={text ? undefined : 'Move up'}
        disabled={index === 0}
        onClick={() => move(-1)}
      >
        {text ? 'Move up' : <ArrowIcon up />}
      </button>
      <button
        type="button"
        className={text ? smallButtonClass : iconButtonClass}
        aria-label={text ? undefined : `Move ${info.label} down`}
        title={text ? undefined : 'Move down'}
        disabled={index === count - 1}
        onClick={() => move(1)}
      >
        {text ? 'Move down' : <ArrowIcon />}
      </button>
    </>
  );

  return (
    <li
      ref={rowRef}
      data-provider={info.id}
      data-state={on ? 'on' : 'off'}
      className={`rounded-md border bg-background transition-[box-shadow,background-color] duration-150 motion-reduce:transition-none ${over ? 'ring-2 ring-ring' : ''}`}
    >
      <div className="flex min-h-14 items-center gap-1 px-1">
        <button
          ref={handleRef}
          type="button"
          aria-label={`Reorder ${info.label}`}
          aria-describedby={`${keyId}-hint`}
          title="Drag, or press the up and down arrow keys, to reorder"
          className={`${iconButtonClass} cursor-grab active:cursor-grabbing`}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              move(e.key === 'ArrowUp' ? -1 : 1, true);
            }
          }}
        >
          <GripIcon />
        </button>
        <span id={`${keyId}-hint`} hidden>
          Press the up or down arrow key to move it.
        </span>
        <span data-slot="provider-name" title={info.label} className="min-w-0 flex-1 truncate text-base font-medium">
          {info.label}
        </span>
        {badge && (
          <span
            data-slot="provider-badge"
            className="shrink-0 rounded-md border px-2 py-0.5 text-sm whitespace-nowrap text-muted-foreground"
          >
            {badge}
          </span>
        )}
        <span className="hidden shrink-0 sm:contents">{arrows(false)}</span>
        <Switch
          checked={on}
          label={`Use ${info.label}`}
          onCheckedChange={(checked) => store.update({ enabled: { ...s.enabled, [info.id]: checked } })}
        />
        <button
          type="button"
          className={iconButtonClass}
          aria-label={`${info.label} details`}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
        >
          <Chevron open={open} />
        </button>
      </div>
      <div id={panelId} hidden={!open} className="space-y-3 border-t px-3 pt-3 pb-4">
        {info.notice && <p className={helpClass}>{info.notice}</p>}
        <p className="text-sm">
          <span className="font-medium">Cost: </span>
          {info.cost}
        </p>
        <div className="flex flex-wrap gap-2 sm:hidden">{arrows(true)}</div>
        {byok && (
          <div className="space-y-1">
            <label htmlFor={keyId} className={labelClass}>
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
              <a
                href={info.keyUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center text-base underline hover:no-underline"
              >
                Get a key
              </a>
            )}
          </div>
        )}
        {byok === 'custom' && (
          <div className="space-y-1">
            <label htmlFor={`${keyId}-url`} className={labelClass}>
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
        {hasModelPicker(info) && <ModelField info={info} store={store} loadModels={loadModels} />}
        <TimeoutFields info={info} store={store} />
        <p className="text-sm tabular-nums">
          <span className="font-medium">Used today: </span>
          <span data-usage>{limit ? `${usage} of ${limit} today` : `${usage} today`}</span>
        </p>
        {info.id === 'webllm' && webLLM && <WebLLMDownload store={store} webLLM={webLLM} />}
        {info.id === 'ollama' && showOllama && <OllamaCard store={store} probe={probeOllama} />}
      </div>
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

  if (state === 'ready') return <p className={helpClass}>The model is on this device.</p>;
  return (
    <div className="space-y-1">
      {(rule.reason ?? rule.warning ?? advice.warning) && (
        <p className={helpClass}>{rule.reason ?? rule.warning ?? advice.warning}</p>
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
        <p role="alert" className="text-sm text-destructive">
          The download failed. This device may not support WebGPU.
        </p>
      )}
    </div>
  );
}

function readOpenGroups(storage: Storage | undefined): ProviderGroupId[] | undefined {
  try {
    const raw = JSON.parse(storage?.getItem(OPEN_GROUPS_KEY) ?? 'null');
    if (!Array.isArray(raw)) return undefined;
    return raw.filter((g): g is ProviderGroupId => typeof g === 'string' && g in GROUP_LABELS);
  } catch {
    return undefined;
  }
}

function writeOpenGroups(storage: Storage | undefined, groups: readonly ProviderGroupId[]): void {
  try {
    storage?.setItem(OPEN_GROUPS_KEY, JSON.stringify(groups));
  } catch {
    // Blocked storage: the groups just start closed next time.
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The AI settings panel. It renders fully in the static HTML with the default settings, then shows the stored
 * settings after hydration. Providers sit in four groups (free, on this device, own keys, opt-in); each row is
 * one line with closed details. "More AI settings" holds privacy per feature, downloads, import and export,
 * language and consent. Reset asks in an alert dialog.
 */
export function AiSettingsPanel({
  store,
  showHidden = false,
  openRouterCallbackUrl,
  webLLM,
  features = [],
  showOllama = true,
  showImportExport = true,
  probeOllama,
  loadModels = fetchProviderModels,
  className = 'space-y-6',
}: AiSettingsPanelProps) {
  const s = useAiSettings(store);
  const consent = useAiConsent(store.storage);
  const shown = s.order.map(providerInfo).filter((p) => showHidden || !p.hidden);
  // Usage lives in localStorage: read it only after hydration so the static HTML matches the first render.
  const hydrated = useHydrated();
  const usage = hydrated ? store.usageOn() : NO_USAGE;
  const [status, setStatus] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [openGroups, setOpenGroups] = useState<ReadonlySet<ProviderGroupId>>(() => new Set(DEFAULT_OPEN));
  const openRef = useRef(openGroups);
  openRef.current = openGroups;
  const id = useId();

  // The open groups are a per-viewer convenience in localStorage, read after hydration.
  useEffect(() => {
    const saved = readOpenGroups(store.storage);
    if (saved) setOpenGroups(new Set(saved));
  }, [store.storage]);

  const toggleGroup = (group: ProviderGroupId, open: boolean) => {
    if (openRef.current.has(group) === open) return;
    const next = new Set(openRef.current);
    if (open) next.add(group);
    else next.delete(group);
    openRef.current = next;
    writeOpenGroups(
      store.storage,
      groupOrder(false).filter((g) => next.has(g)),
    );
    setOpenGroups(next);
  };

  const groups = groupOrder(s.keysFirst)
    .map((group) => ({ group, items: shown.filter((p) => providerGroup(p.id) === group) }))
    .filter((g) => g.items.length > 0);

  return (
    <section className={className} aria-label="AI settings">
      <SwitchField
        label="Try my own keys first"
        help="When on, services with your own keys come before the free ones."
        checked={s.keysFirst}
        onCheckedChange={(keysFirst) => store.update({ keysFirst })}
      />
      <div className="space-y-3">
        <h2 id={`${id}-providers`} className="text-xl font-semibold">
          Providers
        </h2>
        <p className={helpClass}>
          AI tries these services from the top. Drag a row, or focus its handle and press the arrow keys, to change the
          order inside a group.
        </p>
        {groups.map(({ group, items }) => {
          const ids = new Set(items.map((p) => p.id));
          const onCount = items.filter((p) => isEnabled(p.id, s.enabled)).length;
          const summary = `${onCount} of ${items.length} on`;
          return (
            <Fold
              key={group}
              data-group={group}
              title={GROUP_LABELS[group]}
              summary={summary}
              open={openGroups.has(group)}
              onToggle={(open) => toggleGroup(group, open)}
            >
              {group === 'keys' && <p className={helpClass}>{KEY_NOTICE}</p>}
              <ol className="space-y-2">
                {items.map((info, i) => (
                  <ProviderRow
                    key={info.id}
                    info={info}
                    index={i}
                    count={items.length}
                    store={store}
                    groupIds={ids}
                    usage={usage[info.id] ?? 0}
                    showOllama={showOllama}
                    probeOllama={probeOllama}
                    openRouterCallbackUrl={openRouterCallbackUrl}
                    webLLM={webLLM}
                    loadModels={loadModels}
                    announce={setStatus}
                  />
                ))}
              </ol>
            </Fold>
          );
        })}
        <p data-slot="move-status" aria-live="polite" className="sr-only">
          {status}
        </p>
      </div>
      <div className="space-y-3">
        <h2 className="text-xl font-semibold">More AI settings</h2>
        {features.length > 0 && (
          <Fold title="Privacy per feature" summary={plural(features.length, 'feature', 'features')}>
            <PrivacyFields store={store} features={features} />
          </Fold>
        )}
        <Fold title="On-device model downloads">
          <DownloadRulesFields store={store} />
        </Fold>
        {showImportExport && (
          <Fold title="Import and export">
            <ImportExportFields store={store} />
          </Fold>
        )}
        <Fold title="Language and consent">
          <SwitchField
            label="Ask AI to answer in English"
            checked={s.english}
            onCheckedChange={(english) => store.update({ english })}
          />
          <div className="flex flex-wrap items-center gap-2 text-base">
            <span className="min-w-0 flex-1">
              AI consent on this device:{' '}
              <strong>
                {consent.granted === undefined ? 'not asked yet' : consent.granted ? 'allowed' : 'declined'}
              </strong>
            </span>
            {consent.granted !== undefined && (
              <button type="button" className={smallButtonClass} onClick={consent.reset}>
                Ask again
              </button>
            )}
          </div>
        </Fold>
        <button type="button" className={smallButtonClass} onClick={() => setConfirmReset(true)}>
          Reset AI settings
        </button>
      </div>
      <ConfirmDialog
        open={confirmReset}
        title="Reset AI settings?"
        description="The order, switches, models, timeouts and rules go back to the defaults. Your API keys and usage counts are removed."
        confirmLabel="Reset"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          store.reset();
          setConfirmReset(false);
        }}
      />
    </section>
  );
}

/** Every provider id the panel can show, for apps that build their own UI. */
export const PANEL_PROVIDERS = PROVIDERS.map((p) => p.id);
