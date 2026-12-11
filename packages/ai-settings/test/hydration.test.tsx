// @vitest-environment happy-dom
import * as React from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AiSettingsPanel, createAiSettingsStore, localDay, SETTINGS_KEY, USAGE_KEY } from '../src/index.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root | undefined;

beforeEach(() => {
  window.localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  if (root) React.act(() => root?.unmount());
  root = undefined;
  container.remove();
  window.localStorage.clear();
});

describe('AiSettingsPanel hydration', () => {
  it('server HTML matches the first client render when oz-ai:usage and settings are stored', async () => {
    window.localStorage.setItem(USAGE_KEY, JSON.stringify({ [localDay(Date.now())]: { openrouter: 3 } }));
    window.localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ order: ['openrouter', 'g4f'], english: false, updatedAt: 5, schema: 2 }),
    );
    // The server has no localStorage: the static export renders from an empty in-memory store.
    const serverStore = createAiSettingsStore({ storage: null });
    container.innerHTML = renderToString(<AiSettingsPanel store={serverStore} showOllama={false} />);

    const errors: unknown[] = [];
    const clientStore = createAiSettingsStore({ storage: window.localStorage });
    await React.act(async () => {
      root = hydrateRoot(container, <AiSettingsPanel store={clientStore} showOllama={false} />, {
        onRecoverableError: (e) => errors.push(e),
      });
    });

    expect(errors).toEqual([]);
    // After mount the stored values show.
    expect(container.querySelector('li[data-provider="openrouter"] [data-usage]')?.textContent).toBe('3 of 50 today');
    expect(container.querySelector('li[data-provider]')?.getAttribute('data-provider')).toBe('openrouter');
  });
});
