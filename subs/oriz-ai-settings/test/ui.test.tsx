// @vitest-environment happy-dom
import type { ChatDelta } from '@chirag127/oriz-ai';
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AiAssist,
  AiSettingsPanel,
  CONSENT_KEY,
  createAiSettingsStore,
  createSettingsClient,
  KEY_NOTICE,
} from '../src/index.js';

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
    expect(rows()[0]).toBe('g4f');
    expect(rows()).not.toContain('puter');
    expect(container.textContent).toContain(KEY_NOTICE);
    expect(container.textContent).not.toContain('stays on this device');
  });

  it('moves a provider with the up and down buttons, inside its group', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    await render(<AiSettingsPanel store={store} />);
    // The first row of a group cannot move up into the group above.
    expect(container.querySelector('[aria-label="Move Chrome built-in AI up"]')?.hasAttribute('disabled')).toBe(true);
    await click(container.querySelector('[aria-label="Move WebLLM (on this device) up"]'));
    const at = rows().indexOf('webllm');
    expect(rows()[at + 1]).toBe('chrome-ai');
    expect(store.get().order.indexOf('webllm')).toBeLessThan(store.get().order.indexOf('chrome-ai'));
    expect(store.get().order.indexOf('webllm')).toBeGreaterThan(store.get().order.indexOf('grexlabs'));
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
    await click(container.querySelector('li[data-provider="ai-horde"] [role=switch]'));
    expect(store.get().enabled['ai-horde']).toBe(true);
  });

  it('shows the local usage count', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    store.recordUsage('openrouter');
    await render(<AiSettingsPanel store={store} />);
    expect(container.querySelector('li[data-provider="openrouter"] [data-usage]')?.textContent).toBe('1 of 50 today');
  });

  it('reset removes keys after the user confirms in the alert dialog', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    store.update({ keys: { groq: 'k' } });
    await render(<AiSettingsPanel store={store} />);
    await click([...container.querySelectorAll('button')].find((b) => b.textContent === 'Reset AI settings'));
    expect(store.get().keys).toEqual({ groq: 'k' });
    await click([...container.querySelectorAll('[role="alertdialog"] button')].find((b) => b.textContent === 'Reset'));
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

  it('passes timeouts, retries, Ollama URL and the English switch to the client', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    const bodies: Array<Record<string, unknown>> = [];
    const urls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      urls.push(String(input));
      bodies.push(JSON.parse(String(init?.body ?? '{}')));
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: 'ok' } }] })}\n\ndata: [DONE]\n\n`, {
        headers: { 'content-type': 'text/event-stream' },
      });
    }) as unknown as typeof fetch;
    store.update({
      enabled: { g4f: false, 'g4f-oss': false, 'g4f-nvidia': false, 'g4f-groq': false, 'g4f-community': false },
      english: false,
      retries: { pollinations: 0 },
    });
    const client = createSettingsClient(store, { storage: null, fetch: fetchMock });
    expect(await client.chat({ messages: [{ role: 'user', content: 'hi' }] }).text).toBe('ok');
    expect(urls[0]).toBe('https://text.pollinations.ai/openai');
    expect(bodies[0]?.messages).toHaveLength(1);
    store.update({ english: true });
    await client.chat({ messages: [{ role: 'user', content: 'hi' }] }).text;
    expect(bodies[1]?.messages).toHaveLength(2);
    client.dispose();
  });
});

describe('AiSettingsPanel sections', () => {
  it('Ollama Connect probes only after a click and turns the tier on', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    const probe = vi.fn(async () => ({ ok: true, url: 'http://localhost:11434', models: ['llama3.2:1b'] }));
    await render(<AiSettingsPanel store={store} probeOllama={probe} />);
    const card = container.querySelector('[data-slot="ollama-card"]');
    expect(card?.textContent).toContain('OLLAMA_ORIGINS=https://oriz.in');
    expect(probe).not.toHaveBeenCalled();
    await click([...(card?.querySelectorAll('button') ?? [])].find((b) => b.textContent === 'Connect'));
    await vi.waitFor(() => expect(card?.querySelector('[role=status]')?.textContent).toContain('llama3.2:1b'));
    expect(probe).toHaveBeenCalledTimes(1);
    expect(store.get().enabled.ollama).toBe(true);
    expect(store.get().models.ollama).toBe('llama3.2:1b');
  });

  it('shows privacy per feature and never offers a level looser than the floor', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    await render(
      <AiSettingsPanel
        store={store}
        features={[
          { id: 'headline', label: 'Headline ideas' },
          { id: 'notes', label: 'Private notes', floor: 'no-log' },
        ]}
      />,
    );
    const notes = container.querySelector('[data-feature="notes"] select') as HTMLSelectElement | null;
    expect(notes?.value).toBe('no-log');
    expect(notes?.querySelector('option[value="any"]')?.hasAttribute('disabled')).toBe(true);
    const headline = container.querySelector('[data-feature="headline"] select') as HTMLSelectElement | null;
    await React.act(async () => {
      if (headline) headline.value = 'local';
      headline?.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(store.get().featurePrivacy.headline).toBe('local');
  });

  it('loads a live model list on demand and offers auto', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    const loadModels = vi.fn(async () => ['auto:free', 'llama:free']);
    await render(<AiSettingsPanel store={store} loadModels={loadModels} />);
    const row = container.querySelector('li[data-provider="grexlabs"]');
    expect(loadModels).not.toHaveBeenCalled();
    await click([...(row?.querySelectorAll('button') ?? [])].find((b) => b.textContent === 'List models for GrexLabs'));
    await vi.waitFor(() => expect(row?.textContent).toContain('2 models found.'));
    const values = [...(row?.querySelectorAll('datalist option') ?? [])].map((o) => o.getAttribute('value'));
    expect(values).toEqual(['auto', 'auto:free', 'llama:free']);
  });

  it('gives the model List button an accessible name that starts with its visible text (WCAG 2.5.3)', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    await render(<AiSettingsPanel store={store} />);
    const button = [...(container.querySelectorAll('li[data-provider="grexlabs"] button') ?? [])].find((b) =>
      b.textContent?.startsWith('List'),
    );
    expect(button).toBeDefined();
    // No aria-label: the name comes from the content, the visible "List" plus a screen-reader-only suffix.
    expect(button?.hasAttribute('aria-label')).toBe(false);
    expect(button?.textContent).toBe('List models for GrexLabs');
    const hidden = button?.querySelector('.sr-only');
    expect(hidden?.textContent).toBe(' models for GrexLabs');
  });

  it('has timeout and retry fields per tier, import, export and the English switch', async () => {
    const store = createAiSettingsStore({ storage: window.localStorage });
    await render(<AiSettingsPanel store={store} />);
    const row = container.querySelector('li[data-provider="g4f"]');
    const timeout = row?.querySelector('input[data-field="timeout"]') as HTMLInputElement | null;
    const retries = row?.querySelector('input[data-field="retries"]') as HTMLInputElement | null;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    await React.act(async () => {
      setter?.call(timeout, '8');
      timeout?.dispatchEvent(new Event('input', { bubbles: true }));
      setter?.call(retries, '0');
      retries?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(store.get().timeouts.g4f).toBe(8000);
    expect(store.get().retries.g4f).toBe(0);
    expect(container.textContent).toContain('Export settings');
    expect(container.textContent).toContain('Import settings');
    expect(container.textContent).toContain('Ask AI to answer in English');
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
