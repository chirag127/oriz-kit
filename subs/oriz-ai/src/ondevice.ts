/**
 * On-device helpers with transformers.js and Tesseract.js. Nothing downloads on its own: `download()` runs only
 * after the user taps, shows the size first, and the run helpers refuse a model not loaded in this instance.
 * Models may load from the network even when previously cached, so each instance requires a new Download action.
 */

export type OnDeviceTask = 'background-removal' | 'speech-to-text' | 'image-caption' | 'ocr';

export interface OnDeviceModel {
  id: string;
  task: OnDeviceTask;
  label: string;
  /** Hugging Face repo, or the Tesseract language code for OCR. */
  repo: string;
  dtype?: string;
  device?: 'wasm' | 'webgpu';
  /** Download size in bytes (sum of the files the pipeline loads). */
  bytes: number;
  license: string;
  /** Offered only after an extra opt-in (large or WebGPU only). */
  optIn: boolean;
}

/** Sizes were read from the Hugging Face and GitHub file listings on 2026-12-11. */
export const ON_DEVICE_MODELS: readonly OnDeviceModel[] = [
  {
    id: 'modnet',
    task: 'background-removal',
    label: 'MODNet (portraits)',
    repo: 'Xenova/modnet',
    dtype: 'q8',
    bytes: 6_632_188,
    license: 'Apache-2.0',
    optIn: false,
  },
  {
    id: 'birefnet-lite',
    task: 'background-removal',
    label: 'BiRefNet lite (HD, needs WebGPU)',
    repo: 'onnx-community/BiRefNet_lite-ONNX',
    dtype: 'fp16',
    device: 'webgpu',
    bytes: 114_538_221,
    license: 'MIT',
    optIn: true,
  },
  {
    id: 'whisper-tiny',
    task: 'speech-to-text',
    label: 'Whisper tiny (many languages)',
    repo: 'onnx-community/whisper-tiny',
    dtype: 'q8',
    bytes: 40_844_231,
    license: 'MIT',
    optIn: false,
  },
  {
    id: 'smolvlm-256m',
    task: 'image-caption',
    label: 'SmolVLM 256M (image descriptions)',
    repo: 'HuggingFaceTB/SmolVLM-256M-Instruct',
    dtype: 'q4f16',
    bytes: 188_843_109,
    license: 'Apache-2.0',
    optIn: true,
  },
];

/** Tesseract `tessdata_fast` sizes in bytes. English was read from GitHub; the rest are rounded from the listing. */
export const TESSERACT_LANG_BYTES: Readonly<Record<string, number>> = {
  eng: 4_113_088,
  hin: 1_100_000,
  ben: 900_000,
  tam: 3_200_000,
  tel: 2_800_000,
  mar: 2_100_000,
  kan: 3_600_000,
  guj: 1_400_000,
  mal: 5_300_000,
  pan: 500_000,
  urd: 1_400_000,
};

/** Above this size, suggest Wi-Fi before the download. */
export const WIFI_HINT_BYTES = 50_000_000;

export function formatBytes(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(bytes >= 1e8 ? 0 : 1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}

export interface NetworkInfo {
  saveData: boolean;
  effectiveType: string | undefined;
  /** 2G or slower. */
  slow: boolean;
}

type NavLike = { connection?: { saveData?: boolean; effectiveType?: string } } | undefined;

export function networkInfo(nav: NavLike = globalThis.navigator as NavLike): NetworkInfo {
  const c = nav?.connection;
  const effectiveType = c?.effectiveType;
  return { saveData: Boolean(c?.saveData), effectiveType, slow: effectiveType === '2g' || effectiveType === 'slow-2g' };
}

export interface DownloadAdvice {
  size: string;
  /** Suggest Wi-Fi (above 50 MB). */
  wifiHint: boolean;
  /** False on 2G or with Data Saver: never start a download without a tap there. */
  autoAllowed: boolean;
  /** A short sentence to show next to the Download button, if any. */
  warning?: string;
}

export function downloadAdvice(bytes: number, net: NetworkInfo = networkInfo()): DownloadAdvice {
  const size = formatBytes(bytes);
  const wifiHint = bytes > WIFI_HINT_BYTES;
  const autoAllowed = !net.saveData && !net.slow;
  let warning: string | undefined;
  if (net.saveData) warning = `Data Saver is on. This download is ${size}.`;
  else if (net.slow) warning = `Your connection is slow. This download is ${size}.`;
  else if (wifiHint) warning = `This download is ${size}. Wi-Fi is better.`;
  return { size, wifiHint, autoAllowed, ...(warning && { warning }) };
}

export async function hasWebGPU(nav: unknown = globalThis.navigator): Promise<boolean> {
  const gpu = (nav as { gpu?: { requestAdapter(): Promise<unknown> } } | undefined)?.gpu;
  if (!gpu) return false;
  try {
    return Boolean(await gpu.requestAdapter());
  } catch {
    return false;
  }
}

type Pipe = (input: unknown, opts?: Record<string, unknown>) => Promise<unknown>;

/** The part of `@huggingface/transformers` used here. Pass `() => import('@huggingface/transformers')`. */
export interface TransformersModule {
  pipeline(task: string, model: string, opts?: Record<string, unknown>): Promise<Pipe>;
  env?: { allowLocalModels?: boolean };
}

export interface TesseractWorker {
  recognize(image: unknown): Promise<{ data: { text: string } }>;
  terminate(): Promise<unknown>;
}

/** The part of `tesseract.js` used here. Pass `() => import('tesseract.js')`. */
export interface TesseractModule {
  createWorker(lang: string, oem?: number, opts?: Record<string, unknown>): Promise<TesseractWorker>;
}

export interface DownloadProgress {
  loaded: number;
  total: number;
  /** 0 to 1. */
  fraction: number;
}

export class NotDownloadedError extends Error {
  override name = 'NotDownloadedError';
}

export interface OnDeviceOptions {
  transformers?: () => Promise<TransformersModule>;
  tesseract?: () => Promise<TesseractModule>;
  /** Storage for obsolete download marks. Forget removes the legacy key; marks never authorize loading. */
  storage?: Storage | null;
}

const READY_KEY = 'oz-ai:on-device-ready';

function defaultLocal(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

/** Returns the model entry for an id, including `tesseract-<lang>` ids for OCR. */
export function onDeviceModel(id: string): OnDeviceModel {
  const found = ON_DEVICE_MODELS.find((m) => m.id === id);
  if (found) return found;
  const lang = /^tesseract-([a-z]{3})$/.exec(id)?.[1];
  const bytes = lang ? TESSERACT_LANG_BYTES[lang] : undefined;
  if (lang && bytes) {
    return {
      id,
      task: 'ocr',
      label: `Tesseract OCR (${lang})`,
      repo: lang,
      bytes,
      license: 'Apache-2.0',
      optIn: false,
    };
  }
  throw new TypeError(`Unknown on-device model: ${id}`);
}

export interface OnDevice {
  /** True only after a successful Download in this instance and until the model is forgotten. */
  isDownloaded(id: string): boolean;
  /** Call only from a user tap. Loads the model, potentially from the network, and marks it ready in this instance. */
  download(id: string, opts?: { onProgress?: (p: DownloadProgress) => void }): Promise<void>;
  /** Invalidates this instance's runtime and removes legacy marks; cached files remain. */
  forget(id: string): void;
  /** Returns the transformers.js output (a RawImage with the background removed). */
  removeBackground(image: unknown, opts?: { model?: 'modnet' | 'birefnet-lite' }): Promise<unknown>;
  transcribe(audio: unknown, opts?: { language?: string }): Promise<string>;
  describeImage(image: unknown, opts?: { prompt?: string }): Promise<string>;
  ocr(image: unknown, opts?: { lang?: string }): Promise<string>;
}

export function createOnDevice(opts: OnDeviceOptions = {}): OnDevice {
  const storage = opts.storage === null ? undefined : (opts.storage ?? defaultLocal());
  const ready = new Set<string>();
  const pipes = new Map<string, Promise<Pipe>>();
  const workers = new Map<string, Promise<TesseractWorker>>();
  const downloads = new Map<Promise<Pipe> | Promise<TesseractWorker>, number>();
  const notReady = (id: string) => new NotDownloadedError(`Download ${onDeviceModel(id).label} first`);

  const loadPipe = (model: OnDeviceModel, onProgress?: (p: DownloadProgress) => void): Promise<Pipe> => {
    let pipe = pipes.get(model.id);
    if (pipe) return pipe;
    if (!opts.transformers) return Promise.reject(new Error('transformers.js is not set up'));
    const files = new Map<string, number>();
    const task = model.task === 'image-caption' ? 'image-text-to-text' : model.task;
    const pipeTask = task === 'speech-to-text' ? 'automatic-speech-recognition' : task;
    pipe = Promise.resolve().then(() => {
      if (pipes.get(model.id) !== pipe) throw notReady(model.id);
      return opts.transformers!();
    }).then((tf) => {
      if (pipes.get(model.id) !== pipe) throw notReady(model.id);
      if (tf.env) tf.env.allowLocalModels = false;
      return tf.pipeline(pipeTask, model.repo, {
        ...(model.dtype && { dtype: model.dtype }),
        ...(model.device && { device: model.device }),
        progress_callback: (e: { file?: string; loaded?: number }) => {
          if (pipes.get(model.id) !== pipe || !e.file || typeof e.loaded !== 'number') return;
          files.set(e.file, e.loaded);
          const loaded = [...files.values()].reduce((a, b) => a + b, 0);
          onProgress?.({ loaded, total: model.bytes, fraction: Math.min(1, loaded / model.bytes) });
        },
      });
    });
    pipe.catch(() => {
      if (pipes.get(model.id) === pipe) pipes.delete(model.id);
    });
    pipes.set(model.id, pipe);
    return pipe;
  };

  const loadWorker = (lang: string): Promise<TesseractWorker> => {
    let worker = workers.get(lang);
    if (worker) return worker;
    if (!opts.tesseract) return Promise.reject(new Error('Tesseract.js is not set up'));
    worker = Promise.resolve().then(() => {
      if (workers.get(lang) !== worker) throw notReady(`tesseract-${lang}`);
      return opts.tesseract!();
    }).then((t) => {
      if (workers.get(lang) !== worker) throw notReady(`tesseract-${lang}`);
      return t.createWorker(lang);
    });
    worker.catch(() => {
      if (workers.get(lang) === worker) workers.delete(lang);
    });
    workers.set(lang, worker);
    return worker;
  };

  const usePipe = async (id: string, run: (pipe: Pipe) => Promise<unknown>): Promise<unknown> => {
    const pipe = pipes.get(id);
    if (!ready.has(id) || !pipe) throw notReady(id);
    const loaded = await pipe;
    if (!ready.has(id) || pipes.get(id) !== pipe) throw notReady(id);
    return run(loaded);
  };

  const useWorker = async (lang: string, image: unknown): Promise<{ data: { text: string } }> => {
    const id = `tesseract-${lang}`;
    const worker = workers.get(lang);
    if (!ready.has(id) || !worker) throw notReady(id);
    const loaded = await worker;
    if (!ready.has(id) || workers.get(lang) !== worker) throw notReady(id);
    return loaded.recognize(image);
  };

  return {
    isDownloaded: (id) => ready.has(id),
    async download(id, o = {}) {
      const model = onDeviceModel(id);
      const isOcr = model.task === 'ocr';
      const runtime = isOcr ? loadWorker(model.repo) : loadPipe(model, o.onProgress);
      downloads.set(runtime, (downloads.get(runtime) ?? 0) + 1);
      const current = () => (isOcr ? workers.get(model.repo) : pipes.get(id)) === runtime;
      try {
        await runtime;
        if (!current()) throw notReady(id);
        o.onProgress?.({ loaded: model.bytes, total: model.bytes, fraction: 1 });
        if (!current()) throw notReady(id);
        ready.add(id);
      } finally {
        const remaining = downloads.get(runtime)! - 1;
        if (remaining) downloads.set(runtime, remaining);
        else {
          downloads.delete(runtime);
          if (!ready.has(id) && current()) {
            if (isOcr) {
              const worker = workers.get(model.repo)!;
              workers.delete(model.repo);
              void worker.then((loaded) => loaded.terminate().catch(() => {}), () => {});
            } else pipes.delete(id);
          }
        }
      }
    },
    forget(id) {
      ready.delete(id);
      pipes.delete(id);
      if (id.startsWith('tesseract-')) {
        const lang = id.slice('tesseract-'.length);
        const worker = workers.get(lang);
        workers.delete(lang);
        if (worker) void worker.then((loaded) => loaded.terminate().catch(() => {}), () => {});
      }
      try {
        storage?.removeItem(READY_KEY);
      } catch {
        // Blocked legacy storage does not affect readiness.
      }
    },
    async removeBackground(image, o = {}) {
      const id = o.model ?? 'modnet';
      return usePipe(id, (pipe) => pipe(image));
    },
    async transcribe(audio, o = {}) {
      const out = (await usePipe('whisper-tiny', (pipe) => pipe(audio, {
        ...(o.language && { language: o.language }),
        task: 'transcribe',
        chunk_length_s: 30,
      }))) as { text?: string };
      return (out.text ?? '').trim();
    },
    async describeImage(image, o = {}) {
      const prompt = o.prompt ?? 'Describe this image in one short sentence for alt text.';
      const out = (await usePipe('smolvlm-256m', (pipe) => pipe(
        [
          {
            role: 'user',
            content: [
              { type: 'image', image },
              { type: 'text', text: prompt },
            ],
          },
        ],
        { max_new_tokens: 64 },
      ))) as Array<{ generated_text?: unknown }>;
      const gen = out[0]?.generated_text;
      if (typeof gen === 'string') return gen.trim();
      const last = Array.isArray(gen) ? (gen.at(-1) as { content?: unknown } | undefined) : undefined;
      return typeof last?.content === 'string' ? last.content.trim() : '';
    },
    async ocr(image, o = {}) {
      const lang = o.lang ?? 'eng';
      const { data } = await useWorker(lang, image);
      return data.text.trim();
    },
  };
}
