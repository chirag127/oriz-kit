'use client';

import { useEffect, useSyncExternalStore } from 'react';

/** The Base UI tooltip wrappers, loaded in their own chunk so they stay out of the first-paint JavaScript. */
export type TooltipModule = typeof import('../ui/tooltip.js');

let loaded: TooltipModule | undefined;
let pending: Promise<TooltipModule> | undefined;
const listeners = new Set<() => void>();

/**
 * Loads the tooltip chunk once. The shell calls it after hydration; call it earlier (for example on idle) to have
 * tooltips ready sooner. Resolves with the module.
 */
export function preloadTooltips(): Promise<TooltipModule> {
  pending ??= import('../ui/tooltip.js').then(
    (mod) => {
      loaded = mod;
      for (const listener of listeners) listener();
      return mod;
    },
    (err: unknown) => {
      pending = undefined;
      throw err;
    },
  );
  return pending;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/**
 * The tooltip module once it is loaded, else `undefined`. During hydration it is always `undefined`, so the server
 * HTML and the first client render match; the chunk starts loading after mount.
 */
export function useTooltipModule(): TooltipModule | undefined {
  const mod = useSyncExternalStore(
    subscribe,
    () => loaded,
    () => undefined,
  );
  useEffect(() => {
    if (!loaded) void preloadTooltips().catch(() => undefined);
  }, []);
  return mod;
}
