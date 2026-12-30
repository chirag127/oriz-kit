import { afterEach, describe, expect, it, vi } from 'vitest';
import { diff, ENDPOINTS, healthOf, probe, stable } from '../scripts/probe-endpoints.js';
import {
  chromeDetectLanguage,
  chromeTranslate,
  codeChallenge,
  createOnDevice,
  downloadAdvice,
  finishOpenRouterConnect,
  formatBytes,
  NotDownloadedError,
  networkInfo,
  OPENROUTER_KEYS_URL,
  onDeviceModel,
  openRouterAuthUrl,
  startOpenRouterConnect,
} from '../src/index.js';
import { MemoryStorage, mockFetch } from './helpers.js';

// ES2023 does not include Promise.withResolvers.
function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const g = globalThis as Record<string, unknown>;
afterEach(() => {
  delete g.Translator;
  delete g.LanguageDetector;
});

describe('download advice', () => {
  it('shows the size and suggests Wi-Fi above 50 MB', () => {
    const fast = { saveData: false, effectiveType: '4g', slow: false };
    expect(downloadAdvice(6_632_188, fast)).toEqual({ size: '6.6 MB', wifiHint: false, autoAllowed: true });
    const big = downloadAdvice(188_843_109, fast);
    expect(big.size).toBe('189 MB');
    expect(big.wifiHint).toBe(true);
    expect(big.warning).toContain('Wi-Fi');
  });

  it('never allows an automatic download on 2G or with Data Saver', () => {
    expect(networkInfo({ connection: { effectiveType: 'slow-2g' } }).slow).toBe(true);
    expect(downloadAdvice(1000, { saveData: true, effectiveType: '4g', slow: false }).autoAllowed).toBe(false);
    expect(downloadAdvice(1000, { saveData: false, effectiveType: '2g', slow: true }).autoAllowed).toBe(false);
  });

  it('formats bytes', () => {
    expect(formatBytes(500)).toBe('1 KB');
    expect(formatBytes(2_500_000_000)).toBe('2.5 GB');
  });
});

describe('on-device helpers', () => {
  it('refuses to run a model that was not downloaded, and loads nothing', async () => {
    const transformers = vi.fn();
    const od = createOnDevice({ transformers, storage: null });
    await expect(od.removeBackground('img')).rejects.toBeInstanceOf(NotDownloadedError);
    expect(transformers).not.toHaveBeenCalled();
  });

  it('downloads from the HF repo after a tap, reports progress, and reuses it in the instance', async () => {
    const run = vi.fn(async () => ({ text: ' hello ' }));
    const pipeline = vi.fn(async (_task: string, _model: string, opts?: Record<string, unknown>) => {
      const cb = opts?.progress_callback as ((e: object) => void) | undefined;
      cb?.({ file: 'a.onnx', loaded: 20_000_000 });
      return run;
    });
    const storage = new MemoryStorage();
    const od = createOnDevice({ transformers: async () => ({ pipeline }), storage });
    const seen: number[] = [];
    await od.download('whisper-tiny', { onProgress: (p) => seen.push(p.fraction) });
    expect(pipeline).toHaveBeenCalledWith(
      'automatic-speech-recognition',
      'onnx-community/whisper-tiny',
      expect.objectContaining({ dtype: 'q8' }),
    );
    expect(seen.at(-1)).toBe(1);
    expect(seen[0]).toBeCloseTo(20_000_000 / 40_844_231);
    expect(await od.transcribe('audio')).toBe('hello');
    await od.download('whisper-tiny');
    expect(pipeline).toHaveBeenCalledTimes(1);
    expect(createOnDevice({ storage }).isDownloaded('whisper-tiny')).toBe(false);
  });

  it('OCR uses a Tesseract worker per language', async () => {
    const recognize = vi.fn(async () => ({ data: { text: 'नमस्ते\n' } }));
    const createWorker = vi.fn(async () => ({ recognize, terminate: async () => undefined }));
    const od = createOnDevice({ tesseract: async () => ({ createWorker }), storage: null });
    expect(onDeviceModel('tesseract-hin').bytes).toBe(1_100_000);
    await od.download('tesseract-hin');
    expect(await od.ocr('img', { lang: 'hin' })).toBe('नमस्ते');
    await od.download('tesseract-hin');
    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(createWorker).toHaveBeenCalledWith('hin');
  });

  it('does not let historical marks load either runtime after a new instance is created', async () => {
    const storage = new MemoryStorage();
    storage.setItem('oz-ai:on-device-ready', JSON.stringify(['modnet', 'whisper-tiny', 'smolvlm-256m', 'tesseract-eng']));
    const run = vi.fn(async () => ({ text: 'transcribed' }));
    const pipeline = vi.fn(async () => run);
    const recognize = vi.fn(async () => ({ data: { text: ' recognized ' } }));
    const createWorker = vi.fn(async () => ({ recognize, terminate: async () => undefined }));
    const transformers = vi.fn(async () => ({ pipeline }));
    const tesseract = vi.fn(async () => ({ createWorker }));
    const od = createOnDevice({ storage, transformers, tesseract });

    for (const id of ['modnet', 'whisper-tiny', 'smolvlm-256m', 'tesseract-eng']) expect(od.isDownloaded(id)).toBe(false);
    await expect(od.removeBackground('image')).rejects.toBeInstanceOf(NotDownloadedError);
    await expect(od.transcribe('audio')).rejects.toBeInstanceOf(NotDownloadedError);
    await expect(od.describeImage('image')).rejects.toBeInstanceOf(NotDownloadedError);
    await expect(od.ocr('image')).rejects.toBeInstanceOf(NotDownloadedError);
    expect(transformers).not.toHaveBeenCalled();
    expect(tesseract).not.toHaveBeenCalled();
    expect(pipeline).not.toHaveBeenCalled();
    expect(createWorker).not.toHaveBeenCalled();

    await od.download('whisper-tiny');
    await od.download('tesseract-eng');
    expect(od.isDownloaded('whisper-tiny')).toBe(true);
    expect(od.isDownloaded('tesseract-eng')).toBe(true);
    expect(await od.transcribe('audio')).toBe('transcribed');
    expect(await od.ocr('image')).toBe('recognized');
    expect(pipeline).toHaveBeenCalledTimes(1);
    expect(createWorker).toHaveBeenCalledTimes(1);
  });

  it('does not restore legacy marks when another instance downloads a different model', async () => {
    const storage = new MemoryStorage();
    storage.setItem('oz-ai:on-device-ready', JSON.stringify(['modnet']));
    const a = createOnDevice({ storage });
    const b = createOnDevice({ storage, transformers: async () => ({ pipeline: async () => async () => ({ text: 'ok' }) }) });
    a.forget('modnet');
    await b.download('whisper-tiny');
    expect(JSON.parse(storage.getItem('oz-ai:on-device-ready') ?? '[]')).not.toContain('modnet');
    expect(a.isDownloaded('modnet')).toBe(false);
    expect(b.isDownloaded('modnet')).toBe(false);
  });

  it('cannot restore legacy marks when two instances forget different models', () => {
    const storage = new MemoryStorage();
    storage.setItem('oz-ai:on-device-ready', JSON.stringify(['modnet', 'tesseract-eng']));
    const a = createOnDevice({ storage });
    const b = createOnDevice({ storage });
    const read = storage.getItem.bind(storage);
    let interleaved = false;
    vi.spyOn(storage, 'getItem').mockImplementation((key) => {
      const snapshot = read(key);
      if (!interleaved) {
        interleaved = true;
        b.forget('tesseract-eng');
      }
      return snapshot;
    });
    a.forget('modnet');
    if (!interleaved) b.forget('tesseract-eng');
    expect(read('oz-ai:on-device-ready')).toBeNull();
  });

  it('invalidates an in-flight transformer download without disturbing its replacement', async () => {
    const storage = new MemoryStorage();
    const oldRun = vi.fn(async () => ({ text: 'old' }));
    const newRun = vi.fn(async () => ({ text: 'new' }));
    const { promise: oldLoad, resolve: resolveOld } = deferred<typeof oldRun>();
    const { promise: started, resolve: signalStarted } = deferred<void>();
    const pipeline = vi.fn().mockImplementationOnce(() => { signalStarted(); return oldLoad; }).mockResolvedValueOnce(newRun);
    const od = createOnDevice({ storage, transformers: async () => ({ pipeline }) });
    const first = od.download('whisper-tiny');
    const concurrent = od.download('whisper-tiny');
    await started;
    expect(pipeline).toHaveBeenCalledTimes(1);
    od.forget('whisper-tiny');
    const replacement = od.download('whisper-tiny');
    await replacement;
    resolveOld(oldRun);
    await expect(first).rejects.toBeInstanceOf(NotDownloadedError);
    await expect(concurrent).rejects.toBeInstanceOf(NotDownloadedError);
    expect(od.isDownloaded('whisper-tiny')).toBe(true);
    expect(await od.transcribe('audio')).toBe('new');
    expect(oldRun).not.toHaveBeenCalled();
    od.forget('whisper-tiny');
    expect(od.isDownloaded('whisper-tiny')).toBe(false);
    await expect(od.transcribe('audio')).rejects.toBeInstanceOf(NotDownloadedError);
    expect(pipeline).toHaveBeenCalledTimes(2);
    expect(JSON.parse(storage.getItem('oz-ai:on-device-ready') ?? '[]')).not.toContain('whisper-tiny');
  });

  it('invalidates an in-flight OCR download, terminates its worker, and keeps its replacement', async () => {
    const storage = new MemoryStorage();
    const oldWorker = { recognize: vi.fn(async () => ({ data: { text: 'old' } })), terminate: vi.fn(async () => undefined) };
    const newWorker = { recognize: vi.fn(async () => ({ data: { text: 'new' } })), terminate: vi.fn(async () => undefined) };
    const { promise: oldLoad, resolve: resolveOld } = deferred<typeof oldWorker>();
    const { promise: started, resolve: signalStarted } = deferred<void>();
    const createWorker = vi.fn().mockImplementationOnce(() => { signalStarted(); return oldLoad; }).mockResolvedValueOnce(newWorker);
    const od = createOnDevice({ storage, tesseract: async () => ({ createWorker }) });
    const first = od.download('tesseract-eng');
    const concurrent = od.download('tesseract-eng');
    await started;
    expect(createWorker).toHaveBeenCalledTimes(1);
    od.forget('tesseract-eng');
    await od.download('tesseract-eng');
    resolveOld(oldWorker);
    await expect(first).rejects.toBeInstanceOf(NotDownloadedError);
    await expect(concurrent).rejects.toBeInstanceOf(NotDownloadedError);
    expect(oldWorker.terminate).toHaveBeenCalledTimes(1);
    expect(od.isDownloaded('tesseract-eng')).toBe(true);
    expect(await od.ocr('image')).toBe('new');
    expect(oldWorker.recognize).not.toHaveBeenCalled();
    od.forget('tesseract-eng');
    await Promise.resolve();
    expect(newWorker.terminate).toHaveBeenCalledTimes(1);
    expect(od.isDownloaded('tesseract-eng')).toBe(false);
    await expect(od.ocr('image')).rejects.toBeInstanceOf(NotDownloadedError);
    expect(createWorker).toHaveBeenCalledTimes(2);
    expect(JSON.parse(storage.getItem('oz-ai:on-device-ready') ?? '[]')).not.toContain('tesseract-eng');
  });

  it('requires another explicit download after either loader fails', async () => {
    const pipeline = vi.fn().mockRejectedValueOnce(new Error('model unavailable')).mockResolvedValue(async () => ({ text: 'ok' }));
    const createWorker = vi.fn().mockRejectedValueOnce(new Error('language unavailable')).mockResolvedValue({
      recognize: async () => ({ data: { text: 'ok' } }),
      terminate: async () => undefined,
    });
    const od = createOnDevice({ storage: null, transformers: async () => ({ pipeline }), tesseract: async () => ({ createWorker }) });
    await expect(od.download('whisper-tiny')).rejects.toThrow('model unavailable');
    await expect(od.download('tesseract-eng')).rejects.toThrow('language unavailable');
    expect(od.isDownloaded('whisper-tiny')).toBe(false);
    expect(od.isDownloaded('tesseract-eng')).toBe(false);
    await expect(od.transcribe('audio')).rejects.toBeInstanceOf(NotDownloadedError);
    await expect(od.ocr('image')).rejects.toBeInstanceOf(NotDownloadedError);
    expect(pipeline).toHaveBeenCalledTimes(1);
    expect(createWorker).toHaveBeenCalledTimes(1);
    await od.download('whisper-tiny');
    await od.download('tesseract-eng');
    expect(await od.transcribe('audio')).toBe('ok');
    expect(await od.ocr('image')).toBe('ok');
    expect(pipeline).toHaveBeenCalledTimes(2);
    expect(createWorker).toHaveBeenCalledTimes(2);
  });

  it('does not run an operation queued before forgetting either runtime', async () => {
    const run = vi.fn(async () => ({ text: 'old' }));
    const recognize = vi.fn(async () => ({ data: { text: 'old' } }));
    const od = createOnDevice({
      storage: null,
      transformers: async () => ({ pipeline: async () => run }),
      tesseract: async () => ({ createWorker: async () => ({ recognize, terminate: async () => undefined }) }),
    });
    await od.download('whisper-tiny');
    await od.download('tesseract-eng');
    const transcription = od.transcribe('audio');
    const recognition = od.ocr('image');
    od.forget('whisper-tiny');
    od.forget('tesseract-eng');
    await expect(transcription).rejects.toBeInstanceOf(NotDownloadedError);
    await expect(recognition).rejects.toBeInstanceOf(NotDownloadedError);
    expect(run).not.toHaveBeenCalled();
    expect(recognize).not.toHaveBeenCalled();
  });

  it('honors reentrant forget inside either module loader', async () => {
    const pipeline = vi.fn();
    const createWorker = vi.fn();
    const od = createOnDevice({
      storage: null,
      transformers: async () => { od.forget('modnet'); return { pipeline }; },
      tesseract: async () => { od.forget('tesseract-eng'); return { createWorker }; },
    });
    await expect(od.download('modnet')).rejects.toBeInstanceOf(NotDownloadedError);
    await expect(od.download('tesseract-eng')).rejects.toBeInstanceOf(NotDownloadedError);
    expect(pipeline).not.toHaveBeenCalled();
    expect(createWorker).not.toHaveBeenCalled();
    expect(od.isDownloaded('modnet')).toBe(false);
    expect(od.isDownloaded('tesseract-eng')).toBe(false);
  });

  it('disposes an uncommitted worker when completion progress throws, without breaking a concurrent download', async () => {
    const firstWorker = { recognize: vi.fn(async () => ({ data: { text: 'old' } })), terminate: vi.fn(async () => undefined) };
    const worker = { recognize: vi.fn(async () => ({ data: { text: 'ok' } })), terminate: vi.fn(async () => undefined) };
    const createWorker = vi.fn().mockResolvedValueOnce(firstWorker).mockResolvedValueOnce(worker);
    const od = createOnDevice({ storage: null, tesseract: async () => ({ createWorker }) });
    await expect(od.download('tesseract-eng', { onProgress: () => { throw new Error('progress failed'); } })).rejects.toThrow('progress failed');
    await Promise.resolve();
    expect(firstWorker.terminate).toHaveBeenCalledTimes(1);
    expect(od.isDownloaded('tesseract-eng')).toBe(false);
    const failed = od.download('tesseract-eng', { onProgress: () => { throw new Error('progress failed'); } });
    const succeeds = od.download('tesseract-eng');
    await expect(failed).rejects.toThrow('progress failed');
    await succeeds;
    expect(createWorker).toHaveBeenCalledTimes(2);
    expect(worker.terminate).not.toHaveBeenCalled();
    expect(await od.ocr('image')).toBe('ok');
  });

  it('keeps a replacement when an older load rejects and ignores stale progress', async () => {
    const { promise, reject } = deferred<(input: unknown) => Promise<unknown>>();
    const { promise: started, resolve: signalStarted } = deferred<void>();
    let oldProgress: ((event: { file?: string; loaded?: number }) => void) | undefined;
    const progress = vi.fn();
    const pipeline = vi.fn((_task: string, _model: string, opts?: Record<string, unknown>) => {
      if (!oldProgress) {
        oldProgress = opts?.progress_callback as typeof oldProgress;
        signalStarted();
        return promise;
      }
      return Promise.resolve(async () => ({ text: 'new' }));
    });
    const od = createOnDevice({ storage: null, transformers: async () => ({ pipeline }) });
    const old = od.download('whisper-tiny', { onProgress: progress });
    await started;
    od.forget('whisper-tiny');
    await od.download('whisper-tiny');
    oldProgress?.({ file: 'old', loaded: 1 });
    reject(new Error('old failed'));
    await expect(old).rejects.toThrow('old failed');
    expect(progress).not.toHaveBeenCalled();
    expect(od.isDownloaded('whisper-tiny')).toBe(true);
    expect(await od.transcribe('audio')).toBe('new');
    expect(pipeline).toHaveBeenCalledTimes(2);
  });

  it('keeps a replacement when completion progress forgets either runtime', async () => {
    const oldRun = vi.fn(async () => ({ text: 'old' }));
    const newRun = vi.fn(async () => ({ text: 'new' }));
    const pipeline = vi.fn().mockResolvedValueOnce(oldRun).mockResolvedValueOnce(newRun);
    const oldWorker = { recognize: vi.fn(async () => ({ data: { text: 'old' } })), terminate: vi.fn(async () => undefined) };
    const newWorker = { recognize: vi.fn(async () => ({ data: { text: 'new' } })), terminate: vi.fn(async () => undefined) };
    const createWorker = vi.fn().mockResolvedValueOnce(oldWorker).mockResolvedValueOnce(newWorker);
    const od = createOnDevice({ storage: null, transformers: async () => ({ pipeline }), tesseract: async () => ({ createWorker }) });
    let modelReplacement!: Promise<void>;
    const oldModel = od.download('whisper-tiny', { onProgress: () => {
      od.forget('whisper-tiny');
      modelReplacement = od.download('whisper-tiny');
    } });
    await expect(oldModel).rejects.toBeInstanceOf(NotDownloadedError);
    await modelReplacement;
    expect(await od.transcribe('audio')).toBe('new');
    expect(oldRun).not.toHaveBeenCalled();
    expect(pipeline).toHaveBeenCalledTimes(2);

    let ocrReplacement!: Promise<void>;
    const oldOcr = od.download('tesseract-eng', { onProgress: () => {
      od.forget('tesseract-eng');
      ocrReplacement = od.download('tesseract-eng');
    } });
    await expect(oldOcr).rejects.toBeInstanceOf(NotDownloadedError);
    await ocrReplacement;
    expect(await od.ocr('image')).toBe('new');
    expect(oldWorker.recognize).not.toHaveBeenCalled();
    expect(oldWorker.terminate).toHaveBeenCalledTimes(1);
    expect(newWorker.terminate).not.toHaveBeenCalled();
    expect(createWorker).toHaveBeenCalledTimes(2);
  });

  it('keeps the OCR replacement when an older worker load rejects', async () => {
    const { promise: oldLoad, reject: rejectOld } = deferred<{ recognize: (image: unknown) => Promise<{ data: { text: string } }>; terminate: () => Promise<void> }>();
    const { promise: started, resolve: signalStarted } = deferred<void>();
    const worker = { recognize: vi.fn(async () => ({ data: { text: 'new' } })), terminate: vi.fn(async () => undefined) };
    const createWorker = vi.fn().mockImplementationOnce(() => { signalStarted(); return oldLoad; }).mockResolvedValueOnce(worker);
    const od = createOnDevice({ storage: null, tesseract: async () => ({ createWorker }) });
    const old = od.download('tesseract-eng');
    await started;
    od.forget('tesseract-eng');
    await od.download('tesseract-eng');
    rejectOld(new Error('old worker failed'));
    await expect(old).rejects.toThrow('old worker failed');
    expect(od.isDownloaded('tesseract-eng')).toBe(true);
    expect(await od.ocr('image')).toBe('new');
    expect(worker.terminate).not.toHaveBeenCalled();
    expect(createWorker).toHaveBeenCalledTimes(2);
  });

  it('requires another explicit download after either module importer rejects', async () => {
    const pipeline = vi.fn(async () => async () => ({ text: 'transcribed' }));
    const worker = { recognize: vi.fn(async () => ({ data: { text: 'recognized' } })), terminate: vi.fn(async () => undefined) };
    const createWorker = vi.fn(async () => worker);
    const transformers = vi.fn().mockRejectedValueOnce(new Error('transformer import failed')).mockResolvedValue({ pipeline });
    const tesseract = vi.fn().mockRejectedValueOnce(new Error('OCR import failed')).mockResolvedValue({ createWorker });
    const od = createOnDevice({ storage: null, transformers, tesseract });
    await expect(od.download('whisper-tiny')).rejects.toThrow('transformer import failed');
    await expect(od.download('tesseract-eng')).rejects.toThrow('OCR import failed');
    expect(od.isDownloaded('whisper-tiny')).toBe(false);
    expect(od.isDownloaded('tesseract-eng')).toBe(false);
    await expect(od.transcribe('audio')).rejects.toBeInstanceOf(NotDownloadedError);
    await expect(od.ocr('image')).rejects.toBeInstanceOf(NotDownloadedError);
    expect(transformers).toHaveBeenCalledTimes(1);
    expect(tesseract).toHaveBeenCalledTimes(1);
    expect(pipeline).not.toHaveBeenCalled();
    expect(createWorker).not.toHaveBeenCalled();
    await od.download('whisper-tiny');
    await od.download('tesseract-eng');
    expect(await od.transcribe('audio')).toBe('transcribed');
    expect(await od.ocr('image')).toBe('recognized');
    expect(transformers).toHaveBeenCalledTimes(2);
    expect(tesseract).toHaveBeenCalledTimes(2);
  });

  it('does not start loaders if forgotten while module imports are pending', async () => {
    const pipeline = vi.fn();
    const createWorker = vi.fn();
    const { promise: transformers, resolve: resolveTransformers } = deferred<{ pipeline: typeof pipeline }>();
    const { promise: tesseract, resolve: resolveTesseract } = deferred<{ createWorker: typeof createWorker }>();
    const { promise: transformersStarted, resolve: startTransformers } = deferred<void>();
    const { promise: tesseractStarted, resolve: startTesseract } = deferred<void>();
    const od = createOnDevice({
      storage: null,
      transformers: () => { startTransformers(); return transformers; },
      tesseract: () => { startTesseract(); return tesseract; },
    });
    const modelDownload = od.download('modnet');
    const ocrDownload = od.download('tesseract-eng');
    await Promise.all([transformersStarted, tesseractStarted]);
    od.forget('modnet');
    od.forget('tesseract-eng');
    resolveTransformers({ pipeline });
    resolveTesseract({ createWorker });
    await expect(modelDownload).rejects.toBeInstanceOf(NotDownloadedError);
    await expect(ocrDownload).rejects.toBeInstanceOf(NotDownloadedError);
    expect(pipeline).not.toHaveBeenCalled();
    expect(createWorker).not.toHaveBeenCalled();
    expect(od.isDownloaded('modnet')).toBe(false);
    expect(od.isDownloaded('tesseract-eng')).toBe(false);
  });
});

describe('Chrome built-in helpers', () => {
  it('translate returns undefined while the model still needs a download', async () => {
    const create = vi.fn();
    g.Translator = { availability: async () => 'downloadable', create };
    expect(await chromeTranslate('hi', 'en', 'hi')).toBeUndefined();
    expect(create).not.toHaveBeenCalled();
  });

  it('translate and detect use the APIs when ready', async () => {
    g.Translator = { availability: async () => 'available', create: async () => ({ translate: async () => 'नमस्ते' }) };
    g.LanguageDetector = {
      availability: async () => 'available',
      create: async () => ({ detect: async () => [{ detectedLanguage: 'hi', confidence: 0.9 }] }),
    };
    expect(await chromeTranslate('hello', 'en', 'hi')).toBe('नमस्ते');
    expect(await chromeDetectLanguage('नमस्ते')).toBe('hi');
  });
});

describe('OpenRouter PKCE connect', () => {
  it('builds the S256 auth URL (RFC 7636 test vector)', async () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    expect(await codeChallenge(verifier)).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
    const url = new URL(await openRouterAuthUrl('https://oriz.in/settings/', verifier));
    expect(url.origin + url.pathname).toBe('https://openrouter.ai/auth');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('callback_url')).toBe('https://oriz.in/settings/');
  });

  it('trades the code for a key and clears the verifier', async () => {
    const storage = new MemoryStorage();
    await startOpenRouterConnect('https://oriz.in/settings/', storage);
    let sent: Record<string, unknown> = {};
    const { fetch } = mockFetch([
      [
        OPENROUTER_KEYS_URL,
        (init) => {
          sent = JSON.parse(String(init?.body));
          return Response.json({ key: 'sk-or-123' });
        },
      ],
    ]);
    const key = await finishOpenRouterConnect({ url: 'https://oriz.in/settings/?code=abc', storage, fetch });
    expect(key).toBe('sk-or-123');
    expect(sent.code).toBe('abc');
    expect(typeof sent.code_verifier).toBe('string');
    expect(storage.length).toBe(0);
    expect(await finishOpenRouterConnect({ url: 'https://oriz.in/settings/', storage, fetch })).toBeUndefined();
  });
});

describe('monthly endpoint probe', () => {
  it('maps status codes to health', () => {
    expect(healthOf(401)).toBe('up');
    expect(healthOf(429)).toBe('up');
    expect(healthOf(404)).toBe('gone');
    expect(healthOf(503)).toBe('down');
  });

  it('reads CORS from the preflight and the response', async () => {
    const e = ENDPOINTS.find((x) => x.id === 'gemini');
    if (!e) throw new Error('missing endpoint');
    const fetch = vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) =>
      init?.method === 'OPTIONS'
        ? new Response(null, { status: 204, headers: { 'access-control-allow-origin': 'https://oriz.in' } })
        : new Response('{}', { status: 400 }),
    ) as unknown as typeof globalThis.fetch;
    expect(await probe(e, fetch)).toEqual({
      id: 'gemini',
      preflightCors: true,
      responseCors: false,
      status: 400,
      health: 'up',
    });
  });

  it('reports only real changes', () => {
    const base = [{ id: 'groq', preflightCors: true, responseCors: true, health: 'up' as const }];
    expect(diff(base, base)).toEqual([]);
    const now = stable({ id: 'groq', preflightCors: false, responseCors: true, status: 401, health: 'up' });
    expect(diff(base, [now])).toEqual(['- groq: preflightCors was true, now false']);
  });
});
