// @vitest-environment happy-dom
import axe from 'axe-core';
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AiSettingsPanel,
  createAiSettingsStore,
  defaultSettings,
  KEY_NOTICE,
  moveTo,
  OPEN_GROUPS_KEY,
  parseSettings,
  type SettingsSync,
  SYNC_KEY,
} from '../src/index.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FREE = ['g4f', 'g4f-oss', 'g4f-nvidia', 'g4f-groq', 'g4f-community', 'pollinations', 'grexlabs'];
const KEYS = ['gemini', 'openrouter', 'groq', 'cohere', 'anthropic', 'custom'];

function fakeSync() {
  const values = new Map<string, unknown>();
  const listeners = new Set<(v: unknown) => void>();
  const sync: SettingsSync & { values: Map<string, unknown> } = {
    values,
    get: async <T,>(key: string) => values.get(key) as T | undefined,
    set: (key, value) => {
      values.set(key, value);
      for (const l of listeners) l(value);
    },
    subscribe: (_key, listener) => {
      listeners.add(listener as (v: unknown) => void);
      return () => listeners.delete(listener as (v: unknown) => void);
    },
  };
  return sync;
}

describe('schema 3 store: groups and keys first', () => {
  it('sorts the default order by group, so Ollama joins the on-device group', () => {
    const s = defaultSettings();
    expect(s.order.slice(0, 7)).toEqual(FREE);
    expect(s.order.slice(7, 10)).toEqual(['chrome-ai', 'webllm', 'ollama']);
    expect(s.order.slice(10, 16)).toEqual(KEYS);
    expect(s.keysFirst).toBe(false);
  });

  it('migrates a schema 2 order once: each group is one block, the order inside a group is kept', () => {
    const s = parseSettings({ schema: 2, order: ['pollinations', 'chrome-ai', 'g4f', 'ollama', 'webllm'] });
    expect(s.keysFirst).toBe(false);
    expect(s.order.slice(0, 7)).toEqual([
      'pollinations',
      'g4f',
      'g4f-oss',
      'g4f-nvidia',
      'g4f-groq',
      'g4f-community',
      'grexlabs',
    ]);
    expect(s.order.slice(7, 10)).toEqual(['chrome-ai', 'ollama', 'webllm']);
  });

  it('keeps own keys first for anyone who put a key provider first', () => {
    const s = parseSettings({ schema: 2, order: ['groq', 'g4f'] });
    expect(s.keysFirst).toBe(true);
    expect(s.order.slice(0, 6)).toEqual(['groq', 'gemini', 'openrouter', 'cohere', 'anthropic', 'custom']);
    expect(s.order[6]).toBe('g4f');
  });

  it('a schema 3 order always follows keysFirst', () => {
    const s = parseSettings({ schema: 3, keysFirst: false, order: ['groq', 'g4f'] });
    expect(s.keysFirst).toBe(false);
    expect(s.order[0]).toBe('g4f');
    expect(s.order.indexOf('groq')).toBeGreaterThan(s.order.indexOf('ollama'));
  });

  it('updates keep groups together, and keysFirst moves own keys to the top', () => {
    const store = createAiSettingsStore({ storage: null, now: () => 1 });
    store.update({ order: moveTo(store.get().order, 'gemini', 'g4f') });
    expect(store.get().order.slice(0, 7)).toEqual(FREE);
    store.update({ keysFirst: true });
    expect(store.get().order.slice(0, 6)).toEqual(KEYS);
    const copy = createAiSettingsStore({ storage: null });
    copy.importJson(store.exportJson());
    expect(copy.get().keysFirst).toBe(true);
  });

  it('API keys always sync, both ways, with no opt-out', async () => {
    const remote = fakeSync();
    const a = createAiSettingsStore({ storage: null, now: () => 100 });
    a.connectSync(remote);
    a.update({ keys: { groq: 'from-a' } });
    expect((remote.values.get(SYNC_KEY) as { keys: unknown }).keys).toEqual({ groq: 'from-a' });

    const b = createAiSettingsStore({ storage: null, now: () => 50 });
    b.connectSync(remote);
    await vi.waitFor(() => expect(b.get().keys).toEqual({ groq: 'from-a' }));
    let t = 200;
    const c = createAiSettingsStore({ storage: null, now: () => t++ });
    c.connectSync(remote);
    await vi.waitFor(() => expect(c.get().keys).toEqual({ groq: 'from-a' }));
    c.update({ keys: { groq: 'from-c', gemini: 'g' } });
    expect(a.get().keys).toEqual({ groq: 'from-c', gemini: 'g' });
  });
});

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
});

const render = async (el: React.ReactElement) => {
  root = createRoot(container);
  await React.act(async () => root?.render(el));
};
const click = async (el: Element | null | undefined) => {
  if (!el) throw new Error('element not found');
  await React.act(async () => (el as HTMLElement).click());
};
const key = async (el: Element | null | undefined, k: string) => {
  if (!el) throw new Error('element not found');
  await React.act(async () => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  });
};
const row = (id: string) => container.querySelector(`li[data-provider="${id}"]`);
const groupRows = (g: string) =>
  [...container.querySelectorAll(`details[data-group="${g}"] li[data-provider]`)].map((li) =>
    li.getAttribute('data-provider'),
  );

describe('AiSettingsPanel redesign', () => {
  it('renders four groups in the static HTML, only "Free, no key" open, with no loading text and no 12 px text', () => {
    const html = renderToString(<AiSettingsPanel store={createAiSettingsStore({ storage: null })} />);
    container.innerHTML = html;
    const groups = [...container.querySelectorAll('details[data-group]')];
    expect(groups.map((g) => g.getAttribute('data-group'))).toEqual(['free', 'device', 'keys', 'opt-in']);
    expect(groups.map((g) => g.hasAttribute('open'))).toEqual([true, false, false, false]);
    expect(groups[0]?.querySelector('summary')?.textContent).toContain('Free, no key');
    expect(groups[0]?.querySelector('summary')?.textContent).toContain('7 of 7 on');
    expect(groupRows('free')).toEqual(FREE);
    expect(html).not.toMatch(/Loading/i);
    expect(html).not.toContain('text-xs');
    expect(html).not.toContain('opacity-70');
    expect(html).toContain(KEY_NOTICE);
    expect(html).not.toContain('stays on this device');
  });

  it('a row is one line: handle, name, short badge, switch and a closed details part', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    await render(<AiSettingsPanel store={store} />);
    const r = row('cohere');
    expect(r?.querySelector('[data-slot="provider-name"]')?.textContent).toBe('Cohere');
    expect(r?.querySelector('[data-slot="provider-name"]')?.getAttribute('title')).toBe('Cohere');
    expect(r?.querySelector('[data-slot="provider-badge"]')?.textContent).toBe('Trial');
    expect(r?.querySelector('button[aria-label="Reorder Cohere"]')).not.toBeNull();
    expect(r?.querySelector('[role="switch"]')?.getAttribute('aria-label')).toBe('Use Cohere');
    const toggle = r?.querySelector('button[aria-label="Cohere details"]');
    const panel = document.getElementById(toggle?.getAttribute('aria-controls') ?? '');
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(panel?.hidden).toBe(true);
    // The full cost text sits in the details.
    expect(panel?.textContent).toContain('Free trial key (1,000 calls a month)');
    await click(toggle);
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(panel?.hidden).toBe(false);
  });

  it('every badge has 10 characters or fewer', async () => {
    await render(<AiSettingsPanel store={createAiSettingsStore({ storage: null })} />);
    const badges = [...container.querySelectorAll('[data-slot="provider-badge"]')].map((b) => b.textContent ?? '');
    expect(badges.length).toBeGreaterThan(5);
    for (const b of badges) expect(b.length).toBeLessThanOrEqual(10);
  });

  it('arrow keys on the handle move a row inside its group and a live region announces it', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    await render(<AiSettingsPanel store={store} />);
    await key(row('g4f')?.querySelector('button[aria-label="Reorder gpt4free (auto)"]'), 'ArrowDown');
    expect(groupRows('free').slice(0, 2)).toEqual(['g4f-oss', 'g4f']);
    expect(container.querySelector('[data-slot="move-status"]')?.textContent).toBe(
      'Moved gpt4free (auto) to place 2 of 7.',
    );
    // The last row of a group never jumps into the next group.
    await key(row('grexlabs')?.querySelector('button[aria-label="Reorder GrexLabs"]'), 'ArrowDown');
    expect(groupRows('free').at(-1)).toBe('grexlabs');
    expect(store.get().order.indexOf('chrome-ai')).toBe(7);
  });

  it('the switch turns a provider on and off', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    await render(<AiSettingsPanel store={store} />);
    const sw = row('ai-horde')?.querySelector('[role="switch"]');
    expect(sw?.getAttribute('aria-checked')).toBe('false');
    await click(sw);
    expect(store.get().enabled['ai-horde']).toBe(true);
    expect(sw?.getAttribute('aria-checked')).toBe('true');
  });

  it('"Try my own keys first" puts the keys group on top', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    await render(<AiSettingsPanel store={store} />);
    const sw = [...container.querySelectorAll('[role="switch"]')].find(
      (b) => b.getAttribute('aria-label') === null && b.id && container.querySelector(`label[for="${b.id}"]`),
    );
    const label = container.querySelector(`label[for="${sw?.id}"]`);
    expect(label?.textContent).toBe('Try my own keys first');
    await click(sw);
    expect(store.get().keysFirst).toBe(true);
    expect(container.querySelector('details[data-group]')?.getAttribute('data-group')).toBe('keys');
  });

  it('remembers which groups each viewer opened', async () => {
    await render(<AiSettingsPanel store={createAiSettingsStore({ storage: window.localStorage })} />);
    const device = container.querySelector('details[data-group="device"]') as HTMLDetailsElement;
    await React.act(async () => {
      device.open = true;
      device.dispatchEvent(new Event('toggle'));
    });
    expect(JSON.parse(window.localStorage.getItem(OPEN_GROUPS_KEY) ?? '[]')).toEqual(['free', 'device']);
    React.act(() => root?.unmount());
    root = undefined;
    await render(<AiSettingsPanel store={createAiSettingsStore({ storage: window.localStorage })} />);
    expect((container.querySelector('details[data-group="device"]') as HTMLDetailsElement).open).toBe(true);
  });

  it('groups privacy per feature by app with a summary line', async () => {
    await render(
      <AiSettingsPanel
        store={createAiSettingsStore({ storage: window.localStorage })}
        features={[
          { id: 'headline', label: 'Headline ideas', app: 'Text' },
          { id: 'notes', label: 'Private notes', app: 'Text', floor: 'no-log' },
          { id: 'alt-text', label: 'Alt text', app: 'Images', floor: 'local' },
        ]}
      />,
    );
    const apps = [...container.querySelectorAll('details[data-app]')];
    expect(apps.map((a) => a.getAttribute('data-app'))).toEqual(['Text', 'Images']);
    expect(apps[0]?.querySelector('summary')?.textContent).toContain(
      '2 features, 1 skips services that may log prompts',
    );
    expect(apps[1]?.querySelector('summary')?.textContent).toContain('1 feature, 1 only on this device');
  });

  it('reset asks in an alert dialog, and Cancel keeps everything', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    store.update({ keys: { groq: 'k' } });
    await render(<AiSettingsPanel store={store} />);
    const open = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Reset AI settings');
    await click(open);
    const dialog = container.querySelector('[role="alertdialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    await click([...(dialog?.querySelectorAll('button') ?? [])].find((b) => b.textContent === 'Cancel'));
    expect(container.querySelector('[role="alertdialog"]')).toBeNull();
    expect(store.get().keys).toEqual({ groq: 'k' });
    await click(open);
    await click(
      [...(container.querySelectorAll('[role="alertdialog"] button') ?? [])].find((b) => b.textContent === 'Reset'),
    );
    expect(store.get().keys).toEqual({});
  });

  it('has no serious or critical axe issues with every part open', async () => {
    await render(
      <main>
        <h1>AI settings</h1>
        <AiSettingsPanel
          store={createAiSettingsStore({ storage: window.localStorage })}
          features={[
            { id: 'headline', label: 'Headline ideas', app: 'Text' },
            { id: 'alt-text', label: 'Alt text', app: 'Images' },
          ]}
        />
      </main>,
    );
    for (const t of container.querySelectorAll('button[aria-expanded="false"]')) await click(t);
    for (const d of container.querySelectorAll('details')) (d as HTMLDetailsElement).open = true;
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    const bad = result.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 80)).join(' | ')}`);
    expect(bad).toEqual([]);
  });
});
