// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Window } from 'happy-dom';
import { ADS_OFF_STORAGE_KEY, readAdsOff, setAdsOff, subscribeAdsState } from '../src/state.js';
import { createAdsenseOwner } from '../src/loader.js';
import { loadAdsenseScript, releaseAdsenseScript, switchAdsOff } from '../src/index.js';
import { consentSource } from './consent.js';

import { installDocument } from './document.js';
let disposeDocument: () => Promise<void>;
let doc: Document;
const cleanup: Array<() => void> = [];
beforeEach(() => {
  disposeDocument = installDocument();
  doc = document;
});
afterEach(async () => {
  for (const dispose of cleanup.splice(0)) dispose();
  await disposeDocument();
});
function input(consent = consentSource()) {
  return { enabled: true, client: 'ca-pub-123', consent: consent.source, consentRevision: 1, routeClass: 'public' as const };
}

it('abandons a direct pending insertion terminally and ignores late load and regrant', () => {
  const permission = consentSource();
  const config = input(permission);
  cleanup.push(() => releaseAdsenseScript(config, doc));
  const first = loadAdsenseScript(config, doc)!;
  expect(first.isConnected).toBe(true);
  permission.set(false);
  expect(first.isConnected).toBe(false);
  first.dispatchEvent(new Event('load'));
  expect(loadAdsenseScript(config, doc)).toBeNull();
  permission.set(true);
  expect(loadAdsenseScript(config, doc)).toBeNull();
  releaseAdsenseScript(config, doc);
  expect(loadAdsenseScript(config, doc)).toBeNull();
  expect(doc.querySelectorAll('script')).toHaveLength(0);
});

it('retains a shared pending script while cancelling only the withdrawn owners request', () => {
  const permission = consentSource();
  const first = createAdsenseOwner(input(permission), doc);
  const second = createAdsenseOwner(input(), doc);
  cleanup.push(() => first.destroy(), () => second.destroy());
  const script = first.request()!;
  first.enqueue();
  second.enqueue();
  expect(doc.defaultView!.adsbygoogle).toBeUndefined();
  const foreign = { foreign: true };
  const queue = doc.defaultView!.adsbygoogle = [foreign];
  permission.set(false);
  expect(script.isConnected).toBe(true);
  expect(queue).toEqual([foreign]);
  script.dispatchEvent(new Event('load'));
  expect(queue).toHaveLength(2);
  expect(queue).toContain(foreign);
  second.destroy();
  expect(script.isConnected).toBe(true);
  expect(queue).toEqual([foreign]);
});

it('global off removes pending owned work but leaves unrelated queue entries', () => {
  const owner = createAdsenseOwner(input(), doc);
  cleanup.push(() => owner.destroy());
  const script = owner.request()!;
  owner.enqueue();
  const foreign = {};
  doc.defaultView!.adsbygoogle = [foreign];
  switchAdsOff(doc);
  expect(script.isConnected).toBe(false);
  expect(doc.defaultView!.adsbygoogle).toEqual([foreign]);
  expect(owner.request()).toBeNull();
});

it('never adopts or removes a matching foreign script', () => {
  const foreign = doc.createElement('script');
  foreign.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-123';
  doc.head.appendChild(foreign);
  const config = input();
  cleanup.push(() => releaseAdsenseScript(config, doc));
  expect(loadAdsenseScript(config, doc)).toBeNull();
  expect(foreign.isConnected).toBe(true);
  expect(doc.querySelectorAll('script')).toHaveLength(1);
});

it('does not retry a terminal script error', () => {
  const owner = createAdsenseOwner(input(), doc);
  cleanup.push(() => owner.destroy());
  const script = owner.request()!;
  owner.enqueue();
  script.dispatchEvent(new Event('error'));
  expect(doc.defaultView!.adsbygoogle).toBeUndefined();
  expect(owner.request()).toBeNull();
  script.dispatchEvent(new Event('load'));
  expect(owner.request()).toBeNull();
  owner.destroy();
  const replacement = createAdsenseOwner(input(), doc);
  cleanup.push(() => replacement.destroy());
  expect(replacement.request()).toBeNull();
  expect(doc.querySelectorAll('script')).toHaveLength(1);
});

it('does not mutate a provider replacement queue when permission is withdrawn', () => {
  const permission = consentSource();
  const owner = createAdsenseOwner(input(permission), doc);
  cleanup.push(() => owner.destroy());
  owner.enqueue();
  owner.request()!.dispatchEvent(new Event('load'));
  const original = doc.defaultView!.adsbygoogle!;
  const request = original[0];
  const foreign = { foreign: true };
  const replacement = [request, foreign];
  doc.defaultView!.adsbygoogle = replacement;
  permission.set(false);
  expect(doc.defaultView!.adsbygoogle).toBe(replacement);
  expect(replacement).toEqual([request, foreign]);
  expect(original).toEqual([request]);
});

it('does not remove unrelated entries after the runtime consumes an owned request', () => {
  const permission = consentSource();
  const owner = createAdsenseOwner(input(permission), doc);
  cleanup.push(() => owner.destroy());
  owner.enqueue();
  const script = owner.request()!;
  script.dispatchEvent(new Event('load'));
  const queue = doc.defaultView!.adsbygoogle!;
  queue.shift();
  const foreign = { foreign: true };
  queue.push(foreign);
  permission.set(false);
  expect(doc.defaultView!.adsbygoogle).toBe(queue);
  expect(queue).toEqual([foreign]);
  expect(script.isConnected).toBe(true);
});

it('isolates saved opt-outs, storage events, fallback memory and global switches by document', async () => {
  const page = new Window({ url: 'https://other.example.invalid', settings: { disableJavaScriptFileLoading: true, enableJavaScriptEvaluation: false } });
  const other = page.document as unknown as Document;
  const createElement = page.document.createElement.bind(page.document);
  const createElementSpy = vi.spyOn(page.document, 'createElement').mockImplementation((...args: Parameters<typeof createElement>) => {
    const element = createElement(...args);
    if (args[0].toLowerCase() === 'script') element.setAttribute('type', 'application/x-offline-test');
    return element;
  });
  try {
    page.localStorage.setItem(ADS_OFF_STORAGE_KEY, '1');
    const first = createAdsenseOwner(input(), doc);
    const second = createAdsenseOwner(input(), other);
    cleanup.push(() => first.destroy(), () => second.destroy());
    expect(first.reason()).toBe('ok');
    expect(second.reason()).toBe('switched-off');
    expect(second.request()).toBeNull();
    let primaryChanges = 0;
    let otherChanges = 0;
    const stopPrimary = subscribeAdsState(() => primaryChanges++, doc);
    const stopOther = subscribeAdsState(() => otherChanges++, other);
    cleanup.push(stopPrimary, stopOther);
    page.localStorage.removeItem(ADS_OFF_STORAGE_KEY);
    page.dispatchEvent(new page.StorageEvent('storage', { key: ADS_OFF_STORAGE_KEY }));
    expect(primaryChanges).toBe(0);
    expect(otherChanges).toBe(1);
    expect(second.reason()).toBe('ok');
    const pendingScript = second.request()!;
    expect(pendingScript.isConnected).toBe(true);
    page.localStorage.setItem(ADS_OFF_STORAGE_KEY, '1');
    page.dispatchEvent(new page.StorageEvent('storage', { key: ADS_OFF_STORAGE_KEY }));
    expect(pendingScript.isConnected).toBe(false);
    expect(first.reason()).toBe('ok');
    page.localStorage.removeItem(ADS_OFF_STORAGE_KEY);
    page.dispatchEvent(new page.StorageEvent('storage', { key: ADS_OFF_STORAGE_KEY }));
    pendingScript.dispatchEvent(new page.Event('load') as unknown as Event);
    expect(second.request()).toBeNull();
    Object.defineProperty(page, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
    expect(setAdsOff(true, undefined, other)).toBe(false);
    expect(readAdsOff(undefined, other)).toBe(true);
    expect(readAdsOff(undefined, doc)).toBe(false);
    expect(first.reason()).toBe('ok');
    expect(second.reason()).toBe('switched-off');
    Object.defineProperty(doc.defaultView, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
    expect(setAdsOff(true, undefined, doc)).toBe(false);
    setAdsOff(false, undefined, other);
    expect(readAdsOff(undefined, doc)).toBe(true);
    expect(readAdsOff(undefined, other)).toBe(false);
    setAdsOff(false, undefined, doc);
    switchAdsOff(doc);
    expect(first.reason()).toBe('switched-off');
    expect(second.reason()).toBe('ok');
    Object.defineProperty(page.navigator, 'connection', { configurable: true, value: { saveData: true } });
    expect(second.reason()).toBe('slow-connection');
    first.destroy(); second.destroy(); stopPrimary(); stopOther();
  } finally {
    createElementSpy.mockRestore();
    await page.happyDOM.close();
  }
});

it('cancels deferred queue requests by identity before load without abandoning another owner', () => {
  const first = createAdsenseOwner(input(), doc);
  const second = createAdsenseOwner(input(), doc);
  cleanup.push(() => first.destroy(), () => second.destroy());
  const script = first.request()!;
  const cancel = first.enqueue()!;
  second.enqueue();
  expect(doc.defaultView!.adsbygoogle).toBeUndefined();
  cancel();
  cancel();
  script.dispatchEvent(new Event('load'));
  expect(doc.defaultView!.adsbygoogle).toHaveLength(1);
  first.destroy();
  expect(doc.defaultView!.adsbygoogle).toHaveLength(1);
  second.destroy();
  expect(doc.defaultView!.adsbygoogle).toEqual([]);
  expect(script.isConnected).toBe(true);
});

it('retains an executed runtime without pretending withdrawal unloads it', () => {
  const permission = consentSource();
  const owner = createAdsenseOwner(input(permission), doc);
  cleanup.push(() => owner.destroy());
  const script = owner.request()!;
  script.dispatchEvent(new Event('load'));
  permission.set(false);
  expect(script.isConnected).toBe(true);
  expect(owner.request()).toBeNull();
  permission.set(true);
  expect(owner.request()).toBe(script);
  owner.destroy();
  expect(script.isConnected).toBe(true);
});
