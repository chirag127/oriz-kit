// Rate limiting for the email-link route.
// In production the Worker uses Cloudflare's Rate Limiting binding (`ratelimits` in wrangler.jsonc).
// Without a binding (tests, local scripts) it falls back to a per-isolate in-memory counter.

/** The shape of a Cloudflare Rate Limiting binding (`env.MY_LIMITER.limit({ key })`). */
export interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

interface Window {
  count: number;
  resetAt: number;
}

const MAX_KEYS = 10_000;

/** Fixed-window counter kept in isolate memory. Approximate, like the binding, and lost when the isolate ends. */
export class MemoryRateLimiter implements RateLimitBinding {
  readonly #windows = new Map<string, Window>();
  readonly #limit: number;
  readonly #periodMs: number;
  readonly #now: () => number;

  constructor(limit: number, periodSeconds: number, now: () => number = Date.now) {
    this.#limit = limit;
    this.#periodMs = periodSeconds * 1000;
    this.#now = now;
  }

  async limit({ key }: { key: string }): Promise<{ success: boolean }> {
    const now = this.#now();
    let window = this.#windows.get(key);
    if (!window || window.resetAt <= now) {
      if (this.#windows.size >= MAX_KEYS) this.#prune(now);
      window = { count: 0, resetAt: now + this.#periodMs };
      this.#windows.set(key, window);
    }
    window.count += 1;
    return { success: window.count <= this.#limit };
  }

  #prune(now: number): void {
    for (const [key, window] of this.#windows) if (window.resetAt <= now) this.#windows.delete(key);
    if (this.#windows.size >= MAX_KEYS) this.#windows.clear();
  }
}

/** Defaults that match the `ratelimits` entries in worker-template/wrangler.jsonc. */
export const DEFAULT_IP_LIMIT = { limit: 5, periodSeconds: 60 } as const;
export const DEFAULT_EMAIL_LIMIT = { limit: 2, periodSeconds: 60 } as const;

export const fallbackIpLimiter = new MemoryRateLimiter(DEFAULT_IP_LIMIT.limit, DEFAULT_IP_LIMIT.periodSeconds);
export const fallbackEmailLimiter = new MemoryRateLimiter(DEFAULT_EMAIL_LIMIT.limit, DEFAULT_EMAIL_LIMIT.periodSeconds);
