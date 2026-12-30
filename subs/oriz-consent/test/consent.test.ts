import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as CookieConsent from 'vanilla-cookieconsent';
import { createConsentController } from '../src/index.js';
import type { ConsentController, ConsentSnapshot } from '../src/index.js';

const cookieName = 'oriz_consent_optin_v1';
let controllers: ConsentController[] = [];

function controller(revision = 1, enabledPurposes: ('analytics' | 'recording' | 'advertising')[] = ['analytics', 'recording', 'advertising']) {
  const instance = createConsentController({ revision, enabledPurposes });
  controllers.push(instance);
  return instance;
}

function savedCookie() {
  const raw = document.cookie.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`));
  return JSON.parse(decodeURIComponent(raw!.slice(cookieName.length + 1)));
}

function save(value: unknown) {
  document.cookie = `${cookieName}=${encodeURIComponent(JSON.stringify(value))}; Path=/; SameSite=Lax`;
}

beforeEach(() => {
  CookieConsent.reset(true);
  document.cookie = `${cookieName}=; Max-Age=0; Path=/`;
  document.body.replaceChildren();
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const instance of controllers) instance.destroy();
  controllers = [];
  CookieConsent.reset(true);
  document.cookie = `${cookieName}=; Max-Age=0; Path=/`;
  document.body.replaceChildren();
});

describe('consent decisions', () => {
  it('starts denied, grants configured purposes, and exposes deeply immutable snapshots', async () => {
    const instance = controller(1, ['analytics', 'recording']);
    const changes: ConsentSnapshot[] = [];
    instance.subscribe((state) => changes.push(state));
    await instance.start();
    expect(instance.snapshot()).toEqual({ revision: 1, decided: false, choices: { analytics: false, recording: false, advertising: false } });
    CookieConsent.acceptCategory('all');
    const accepted = instance.snapshot();
    expect(accepted).toEqual({ revision: 1, decided: true, choices: { analytics: true, recording: true, advertising: false } });
    expect(Object.isFrozen(accepted)).toBe(true);
    expect(Object.isFrozen(accepted.choices)).toBe(true);
    expect(changes.at(-1)).toBe(accepted);
    CookieConsent.acceptCategory([]);
    expect(instance.snapshot()).toEqual({ revision: 1, decided: true, choices: { analytics: false, recording: false, advertising: false } });
    expect(accepted.choices.analytics).toBe(true);
  });

  it('rejects optional purposes as a completed decision and supports partial grants', async () => {
    const instance = controller();
    await instance.start();
    CookieConsent.acceptCategory([]);
    expect(instance.snapshot().decided).toBe(true);
    expect(instance.snapshot().choices).toEqual({ analytics: false, recording: false, advertising: false });
    CookieConsent.acceptCategory(['recording']);
    expect(instance.snapshot().choices).toEqual({ analytics: false, recording: true, advertising: false });
  });

  it('restores only an explicit current opt-in decision', async () => {
    const first = controller();
    await first.start();
    CookieConsent.acceptCategory(['analytics']);
    first.destroy();
    const next = controller();
    await next.start();
    expect(next.snapshot().decided).toBe(true);
    expect(next.snapshot().choices.analytics).toBe(true);
  });

  it('requires another choice after revision or configured-purpose changes', async () => {
    const first = controller();
    await first.start();
    CookieConsent.acceptCategory('all');
    first.destroy();
    const revised = controller(2);
    await revised.start();
    expect(revised.snapshot().decided).toBe(false);
    expect(revised.snapshot().choices.analytics).toBe(false);
    CookieConsent.acceptCategory('all');
    revised.destroy();
    const changed = controller(2, ['analytics']);
    await changed.start();
    expect(changed.snapshot().decided).toBe(false);
  });

  it.each(['unknown', 'expired', 'legacy', 'malformed'] as const)('denies %s persisted decisions', async (variant) => {
    const first = controller();
    await first.start();
    CookieConsent.acceptCategory('all');
    const cookie = savedCookie();
    first.destroy();
    if (variant === 'unknown') cookie.categories.push('unconfigured');
    if (variant === 'expired') cookie.expirationTime = Date.now() - 1;
    if (variant === 'legacy') delete cookie.data;
    if (variant === 'malformed') cookie.categories = 'analytics';
    save(cookie);
    const next = controller();
    await next.start();
    expect(next.snapshot()).toEqual({ revision: 1, decided: false, choices: { analytics: false, recording: false, advertising: false } });
  });

  it('revokes when a stored grant expires during the page lifetime', async () => {
    const instance = controller();
    await instance.start();
    CookieConsent.acceptCategory('analytics');
    const cookie = savedCookie();
    cookie.expirationTime = Date.now() - 1;
    save(cookie);
    expect(instance.snapshot().choices.analytics).toBe(false);
    expect(instance.snapshot().decided).toBe(false);
  });

  it('does not grant when cookie writes silently fail', async () => {
    const instance = controller();
    await instance.start();
    vi.spyOn(document, 'cookie', 'set').mockImplementation(() => {});
    CookieConsent.acceptCategory('all');
    expect(instance.snapshot().decided).toBe(false);
    expect(instance.snapshot().choices.analytics).toBe(false);
  });

  it('does not preserve a stale grant when withdrawal cannot persist', async () => {
    const instance = controller();
    await instance.start();
    CookieConsent.acceptCategory('all');
    expect(instance.snapshot().choices.analytics).toBe(true);
    vi.spyOn(document, 'cookie', 'set').mockImplementation(() => {});
    CookieConsent.acceptCategory([]);
    expect(instance.snapshot().choices.analytics).toBe(false);
  });

  it('denies when persisted cookie access throws', async () => {
    const instance = controller();
    await instance.start();
    CookieConsent.acceptCategory('all');
    vi.spyOn(document, 'cookie', 'get').mockImplementation(() => { throw new DOMException('Blocked', 'SecurityError'); });
    expect(instance.snapshot().choices.analytics).toBe(false);
  });
});

describe('lifecycle and accessible reopening', () => {
  it('reopens preferences with the persistent keyboard-operable button and cleans up', async () => {
    const instance = controller();
    await Promise.all([instance.start(), instance.start()]);
    CookieConsent.acceptCategory([]);
    const control = document.querySelector<HTMLButtonElement>('.oriz-consent-preferences')!;
    expect(control.tagName).toBe('BUTTON');
    expect(control.getAttribute('aria-haspopup')).toBe('dialog');
    control.focus();
    control.click();
    expect(document.documentElement.classList.contains('show--preferences')).toBe(true);
    CookieConsent.hidePreferences();
    instance.showPreferences();
    expect(document.documentElement.classList.contains('show--preferences')).toBe(true);
    instance.destroy();
    expect(document.querySelector('.oriz-consent-preferences')).toBeNull();
    expect(document.querySelector('#cc-main')).toBeNull();
    expect(instance.snapshot().decided).toBe(false);
    expect(document.cookie).toContain(cookieName);
    instance.showPreferences();
    await instance.start();
    expect(document.querySelector('#cc-main')).toBeNull();
  });

  it('unsubscribes and notifies revocation on destroy without retaining listeners', async () => {
    const instance = controller();
    const listener = vi.fn();
    const removed = vi.fn();
    instance.subscribe(listener);
    instance.subscribe(removed)();
    await instance.start();
    CookieConsent.acceptCategory('analytics');
    expect(removed).not.toHaveBeenCalled();
    expect(listener.mock.calls.at(-1)?.[0].choices.analytics).toBe(true);
    instance.destroy();
    expect(listener.mock.calls.at(-1)?.[0].choices.analytics).toBe(false);
  });

  it('does not let another controller replace a live document owner', async () => {
    const first = controller();
    await first.start();
    await expect(controller().start()).rejects.toThrow('Only one consent controller');
    CookieConsent.acceptCategory('analytics');
    expect(first.snapshot().choices.analytics).toBe(true);
  });

  it('can be destroyed during startup without leaving UI or reserving the document', async () => {
    const first = controller();
    const starting = first.start();
    first.destroy();
    await starting;
    expect(document.querySelector('#cc-main')).toBeNull();
    const second = controller();
    await second.start();
    expect(document.querySelector('.oriz-consent-preferences')).not.toBeNull();
  });

  it('rejects executable policy URLs and unknown runtime purposes', () => {
    expect(() => createConsentController({ revision: 1, enabledPurposes: [], privacyUrl: 'javascript:alert(1)' })).toThrow(TypeError);
    expect(() => createConsentController({ revision: 0, enabledPurposes: [] })).toThrow(TypeError);
    expect(() => createConsentController({ revision: 1, enabledPurposes: ['unknown' as 'analytics'] })).toThrow(TypeError);
  });
});
