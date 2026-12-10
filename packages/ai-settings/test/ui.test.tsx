// @vitest-environment happy-dom
import type { ChatDelta } from '@chirag127/oz-ai';
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiAssist, AiSettingsPanel, CONSENT_KEY, createAiSettingsStore, createSettingsClient } from '../src/index.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  React.act(() => root.unmount());
  container.remove();
});

const render = async (el: React.ReactElement) => {
  await React.act(async () => root.render(el));
};
const click = async (el: Element | null | undefined) => {
  if (!el) throw new Error('element not found');
  await React.act(async () => (el as HTMLElement).click());
};
const rows = () => [...container.querySelectorAll('li[data-provider]')].map((li) => li.getAttribute('data-provider'));

describe('AiSettingsPanel', () => {
  it('lists providers in order and hides Puter by default', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    await render(<AiSettingsPanel store={store} />);
    expect(rows()[0]).toBe('pollinations');
    expect(rows()).not.toContain('puter');
    expect(container.textContent).toContain('Your key stays on this device and is sent only to that provider.');
  });

  it('moves a provider with the keyboard buttons', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    await render(<AiSettingsPanel store={store} />);
    await click(container.querySelector('[aria-label="Move Chrome built-in AI up"]'));
    expect(rows().slice(0, 2)).toEqual(['chrome-ai', 'pollinations']);
    expect(store.get().order.slice(0, 2)).toEqual(['chrome-ai', 'pollinations']);
  });

  it('saves a key and a model, and toggles a provider', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    await render(<AiSettingsPanel store={store} />);
    const row = container.querySelector('li[data-provider="gemini"]');
    const [key, model] = [...(row?.querySelectorAll('input:not([type=checkbox])') ?? [])] as HTMLInputElement[];
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    await React.act(async () => {
      setter?.call(key, 'AIza-test');
      key?.dispatchEvent(new Event('input', { bubbles: true }));
      setter?.call(model, 'gemini-2.5-flash');
      model?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(store.get().keys.gemini).toBe('AIza-test');
    expect(store.get().models.gemini).toBe('gemini-2.5-flash');
    expect(key?.type).toBe('password');
    await click(container.querySelector('li[data-provider="ai-horde"] input[type=checkbox]'));
    expect(store.get().enabled['ai-horde']).toBe(true);
  });

  it('shows the local usage count', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    store.recordUsage('openrouter');
    await render(<AiSettingsPanel store={store} />);
    expect(container.querySelector('li[data-provider="openrouter"] [data-usage]')?.textContent).toBe('1 of 50 today');
  });

  it('reset removes keys after confirm', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    store.update({ keys: { groq: 'k' } });
    // happy-dom has no window.confirm; browsers do.
    const confirm = vi.fn(() => true);
    Object.defineProperty(window, 'confirm', { configurable: true, writable: true, value: confirm });
    await render(<AiSettingsPanel store={store} />);
    await click([...container.querySelectorAll('button')].find((b) => b.textContent === 'Reset AI settings'));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(store.get().keys).toEqual({});
  });
});

describe('createSettingsClient', () => {
  it('follows settings changes', () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    const client = createSettingsClient(store, { storage: null });
    expect(client.providers).not.toContain('groq');
    store.update({ keys: { groq: 'k' } });
    expect(client.providers).toContain('groq');
    client.dispose();
  });
});

describe('AiAssist', () => {
  const fakeClient = () => {
    const chat = vi.fn(() =>
      (async function* (): AsyncGenerator<ChatDelta> {
        yield { content: 'Short ' };
        yield { content: 'title' };
      })(),
    );
    return { chat } as unknown as { chat: typeof chat } & Parameters<typeof AiAssist>[0]['client'];
  };

  it('asks for consent once, then fills the field', async () => {
    const client = fakeClient();
    const onFill = vi.fn();
    await render(
      <AiAssist client={client} instruction="Suggest a headline." value="some text" onFill={onFill} privacy="local" />,
    );
    await click(container.querySelector('button'));
    expect(container.querySelector('[role=dialog]')).not.toBeNull();
    expect(client.chat).not.toHaveBeenCalled();
    await click([...container.querySelectorAll('button')].find((b) => b.textContent === 'Allow AI'));
    await vi.waitFor(() => expect(onFill).toHaveBeenLastCalledWith('Short title'));
    expect(JSON.parse(window.localStorage.getItem(CONSENT_KEY) ?? '{}').granted).toBe(true);
    const req = (client.chat.mock.calls[0] as unknown[] | undefined)?.[0] as { privacy?: string };
    expect(req.privacy).toBe('local');
    await click(container.querySelector('button'));
    expect(container.querySelector('[role=dialog]')).toBeNull();
    expect(client.chat).toHaveBeenCalledTimes(2);
  });

  it('does nothing when the user declines', async () => {
    const client = fakeClient();
    await render(<AiAssist client={client} instruction="x" value="y" onFill={vi.fn()} />);
    await click(container.querySelector('button'));
    await click([...container.querySelectorAll('button')].find((b) => b.textContent === 'No thanks'));
    expect(client.chat).not.toHaveBeenCalled();
    expect(container.querySelector('[role=dialog]')).toBeNull();
  });
});
