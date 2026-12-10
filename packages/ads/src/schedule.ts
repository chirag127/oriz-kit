// Runs a callback once: when the browser is idle after page load, or at the first user interaction,
// whichever comes first. Keeps third-party ad code away from the first paint and the first input.

const INTERACTION_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'scroll', 'wheel'] as const;
const LISTENER_OPTIONS: AddEventListenerOptions = { capture: true, passive: true };
/** Delay used when requestIdleCallback is missing (Safari). */
const FALLBACK_DELAY_MS = 2000;

export interface IdleOptions {
  readonly win?: Window;
  /** Longest wait for an idle period after page load, in ms. Default 4000. */
  readonly timeout?: number;
}

type IdleWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
};

/** Calls `callback` once after idle or first interaction. Returns a cancel function. */
export function onIdleOrInteraction(callback: () => void, options: IdleOptions = {}): () => void {
  const win = (options.win ?? window) as IdleWindow;
  const timeout = options.timeout ?? 4000;
  let done = false;
  let idleHandle: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const cleanup = (): void => {
    for (const type of INTERACTION_EVENTS) {
      win.removeEventListener(type, run, LISTENER_OPTIONS);
    }
    win.removeEventListener('load', scheduleIdle);
    if (idleHandle !== undefined) {
      win.cancelIdleCallback?.(idleHandle);
    }
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  };

  function run(): void {
    if (done) return;
    done = true;
    cleanup();
    callback();
  }

  function scheduleIdle(): void {
    if (done) return;
    if (typeof win.requestIdleCallback === 'function') {
      idleHandle = win.requestIdleCallback(run, { timeout });
    } else {
      timer = setTimeout(run, FALLBACK_DELAY_MS);
    }
  }

  for (const type of INTERACTION_EVENTS) {
    win.addEventListener(type, run, LISTENER_OPTIONS);
  }
  if (win.document.readyState === 'complete') {
    scheduleIdle();
  } else {
    win.addEventListener('load', scheduleIdle, { once: true });
  }

  return () => {
    done = true;
    cleanup();
  };
}
