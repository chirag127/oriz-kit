// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyConsent,
  CLARITY_SCRIPT_ID,
  CONSENT_EVENT,
  type ConsentChoice,
  createConsentChoice,
  GA4_SCRIPT_ID,
  initConsentBanner,
  onConsentChange,
  readConsent,
  writeConsent,
} from '../src/index.js';
import { MemoryStorage } from './storage.js';

const config = { gaId: 'G-TEST000000', clarityId: 'clar1ty' };

function reset(): void {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  delete window.gtag;
  delete window.clarity;
  delete window.dataLayer;
  delete window.__orizGaLoaded;
  delete window.__orizClarityLoaded;
}

function bannerMarkup(): HTMLElement {
  document.body.innerHTML = `
    <button type="button" data-consent-open>Privacy choices</button>
    <section data-consent-banner hidden>
      <h2>Your privacy choices</h2>
      <button type="button" data-consent-accept>Accept</button>
      <button type="button" data-consent-reject>Reject</button>
      <input type="checkbox" data-consent-choice="analytics" />
      <input type="checkbox" data-consent-choice="behaviour" />
      <input type="checkbox" data-consent-choice="adsOptOut" />
      <button type="button" data-consent-save>Save</button>
      <p data-consent-status></p>
    </section>`;
  const root = document.querySelector<HTMLElement>('[data-consent-banner]');
  if (!root) throw new Error('banner markup missing');
  return root;
}

const click = (selector: string): void => {
  document.querySelector<HTMLElement>(selector)?.click();
};

describe('applyConsent', () => {
  beforeEach(reset);

  it('loads nothing without consent', () => {
    applyConsent(createConsentChoice({}), config);
    expect(document.getElementById(GA4_SCRIPT_ID)).toBeNull();
    expect(document.getElementById(CLARITY_SCRIPT_ID)).toBeNull();
  });

  it('loads GA4 once and grants only analytics_storage', () => {
    const choice = createConsentChoice({ analytics: true });
    applyConsent(choice, config);
    applyConsent(choice, config);
    const scripts = document.querySelectorAll(`#${GA4_SCRIPT_ID}`);
    expect(scripts).toHaveLength(1);
    expect((scripts[0] as HTMLScriptElement).src).toBe('https://www.googletagmanager.com/gtag/js?id=G-TEST000000');
    const updates = (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>));
    expect(updates).toContainEqual([
      'consent',
      'update',
      { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' },
    ]);
    expect(document.getElementById(CLARITY_SCRIPT_ID)).toBeNull();
  });

  it('loads Clarity only for behaviour consent and sends consentv2', () => {
    applyConsent(createConsentChoice({ behaviour: true }), config);
    expect((document.getElementById(CLARITY_SCRIPT_ID) as HTMLScriptElement).src).toBe(
      'https://www.clarity.ms/tag/clar1ty',
    );
    expect(window.clarity?.q).toContainEqual(['consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' }]);
    expect(document.getElementById(GA4_SCRIPT_ID)).toBeNull();
  });

  it('revokes Clarity and clears its cookies when consent is withdrawn', () => {
    applyConsent(createConsentChoice({ behaviour: true }), config);
    // biome-ignore lint/suspicious/noDocumentCookie: test seeds a Clarity cookie before revoking consent.
    document.cookie = '_clck=abc; path=/';
    applyConsent(createConsentChoice({}), config);
    expect(window.clarity?.q).toContainEqual(['consent', false]);
    expect(document.cookie).not.toContain('_clck=abc');
  });

  it('ignores services with no ID', () => {
    applyConsent(createConsentChoice({ analytics: true, behaviour: true }), {});
    expect(document.head.children).toHaveLength(0);
  });
});

describe('initConsentBanner', () => {
  beforeEach(reset);

  it('shows the banner when nothing is stored and a service is configured', () => {
    const root = bannerMarkup();
    initConsentBanner({ root, config, storage: new MemoryStorage() });
    expect(root.hidden).toBe(false);
  });

  it('stays hidden when no service is configured', () => {
    const root = bannerMarkup();
    initConsentBanner({ root, config: {}, storage: new MemoryStorage() });
    expect(root.hidden).toBe(true);
  });

  it('accept stores the choice, loads both scripts and dispatches the event', () => {
    const root = bannerMarkup();
    const storage = new MemoryStorage();
    const seen: ConsentChoice[] = [];
    document.addEventListener(CONSENT_EVENT, (event) => seen.push((event as CustomEvent<ConsentChoice>).detail));
    initConsentBanner({ root, config, storage });
    click('[data-consent-accept]');
    expect(root.hidden).toBe(true);
    expect(readConsent(storage)).toMatchObject({ analytics: true, behaviour: true, adsOptOut: false });
    expect(document.getElementById(GA4_SCRIPT_ID)).not.toBeNull();
    expect(document.getElementById(CLARITY_SCRIPT_ID)).not.toBeNull();
    expect(seen).toHaveLength(1);
    expect(root.querySelector('[data-consent-status]')?.textContent).toBe('Your privacy choices are saved.');
  });

  it('reject loads nothing and opts out of ads', () => {
    const root = bannerMarkup();
    const storage = new MemoryStorage();
    initConsentBanner({ root, config, storage });
    click('[data-consent-reject]');
    expect(readConsent(storage)).toMatchObject({ analytics: false, behaviour: false, adsOptOut: true });
    expect(document.getElementById(GA4_SCRIPT_ID)).toBeNull();
  });

  it('save uses the checkboxes', () => {
    const root = bannerMarkup();
    const storage = new MemoryStorage();
    initConsentBanner({ root, config, storage });
    (root.querySelector('input[data-consent-choice="behaviour"]') as HTMLInputElement).checked = true;
    click('[data-consent-save]');
    expect(readConsent(storage)).toMatchObject({ analytics: false, behaviour: true });
    expect(document.getElementById(CLARITY_SCRIPT_ID)).not.toBeNull();
    expect(document.getElementById(GA4_SCRIPT_ID)).toBeNull();
  });

  it('applies a stored choice without showing the banner, and the open link refills it', () => {
    const root = bannerMarkup();
    const storage = new MemoryStorage();
    writeConsent(createConsentChoice({ analytics: true }), storage);
    initConsentBanner({ root, config, storage });
    expect(root.hidden).toBe(true);
    expect(document.getElementById(GA4_SCRIPT_ID)).not.toBeNull();
    click('[data-consent-open]');
    expect(root.hidden).toBe(false);
    expect((root.querySelector('input[data-consent-choice="analytics"]') as HTMLInputElement).checked).toBe(true);
  });

  it('treats Global Privacy Control as reject', () => {
    const root = bannerMarkup();
    const storage = new MemoryStorage();
    initConsentBanner({
      root,
      config,
      storage,
      navigator: { globalPrivacyControl: true } as unknown as Navigator,
    });
    expect(root.hidden).toBe(true);
    expect(readConsent(storage)).toMatchObject({ analytics: false, adsOptOut: true });
    expect(document.getElementById(GA4_SCRIPT_ID)).toBeNull();
  });
});

describe('onConsentChange', () => {
  beforeEach(reset);

  it('reports the stored choice and later saves, until unsubscribed', () => {
    const storage = new MemoryStorage();
    writeConsent(createConsentChoice({ surveys: true }), storage);
    const seen: ConsentChoice[] = [];
    const stop = onConsentChange((choice) => seen.push(choice), { storage });
    document.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: createConsentChoice({}) }));
    stop();
    document.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: createConsentChoice({}) }));
    expect(seen.map((choice) => choice.surveys)).toEqual([true, false]);
  });
});
