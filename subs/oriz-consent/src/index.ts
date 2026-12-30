import type * as CookieConsent from 'vanilla-cookieconsent';

export type ConsentPurpose = 'analytics' | 'recording' | 'advertising';

export interface ConsentSnapshot {
  readonly revision: number;
  readonly choices: Readonly<Record<ConsentPurpose, boolean>>;
  readonly decided: boolean;
}

export interface ConsentControllerOptions {
  revision: number;
  enabledPurposes: readonly ConsentPurpose[];
  privacyUrl?: string;
  cookiePolicyUrl?: string;
  onChange?: (snapshot: ConsentSnapshot) => void;
}

export interface ConsentController {
  start(): Promise<void>;
  snapshot(): ConsentSnapshot;
  subscribe(listener: (snapshot: ConsentSnapshot) => void): () => void;
  showPreferences(): void;
  destroy(): void;
}

type CookieConsentApi = typeof CookieConsent;
const purposes: readonly ConsentPurpose[] = ['analytics', 'recording', 'advertising'];
// A separate cookie namespace and explicit marker prevent importing legacy opt-out choices.
const cookieName = 'oriz_consent_optin_v1';
const maxAgeDays = 182;
const owners = new WeakMap<Document, object>();

function immutableSnapshot(revision: number, accepted: readonly string[] = [], decided = false): ConsentSnapshot {
  return Object.freeze({
    revision,
    choices: Object.freeze({
      analytics: accepted.includes('analytics'),
      recording: accepted.includes('recording'),
      advertising: accepted.includes('advertising'),
    }),
    decided,
  });
}

function policyLink(value: string | undefined, label: string): string {
  if (!value) return '';
  const parsed = new URL(value, 'https://oriz.invalid');
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new TypeError('Consent policy URLs must use HTTP or HTTPS');
  }
  const escaped = value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!);
  return `<a href="${escaped}">${label}</a>`;
}

/** No browser access or CookieConsent import occurs until start(). */
export function createConsentController(options: ConsentControllerOptions): ConsentController {
  const { revision, onChange } = options;
  if (!Number.isSafeInteger(revision) || revision < 1) {
    throw new TypeError('Consent revision must be a positive safe integer');
  }
  if (options.enabledPurposes.some((purpose) => !purposes.includes(purpose))) {
    throw new TypeError('Unknown consent purpose');
  }
  const enabled = purposes.filter((purpose) => options.enabledPurposes.includes(purpose));
  const signature = enabled.join(',');
  const footer = [policyLink(options.privacyUrl, 'Privacy policy'), policyLink(options.cookiePolicyUrl, 'Cookie policy')].filter(Boolean).join(' ');
  const identity = {};
  const listeners = new Set<(snapshot: ConsentSnapshot) => void>();
  let state = immutableSnapshot(revision);
  let api: CookieConsentApi | undefined;
  let doc: Document | undefined;
  let button: HTMLButtonElement | undefined;
  let pending: Promise<void> | undefined;
  let destroyed = false;
  let storageFailed = false;
  let expiryTimer: number | undefined;

  function publish(next: ConsentSnapshot): void {
    if (state.decided === next.decided && purposes.every((purpose) => state.choices[purpose] === next.choices[purpose])) return;
    state = next;
    // Notify all consumers even when an unrelated subscriber throws.
    for (const listener of [...listeners, ...(onChange ? [onChange] : [])]) {
      try { listener(state); } catch (error) { queueMicrotask(() => { throw error; }); }
    }
  }

  function persisted(): { categories: string[]; expirationTime: number } | undefined {
    if (!doc) return;
    try {
      const entries = doc.cookie.split(';').map((part) => part.trim()).filter((part) => part.startsWith(`${cookieName}=`));
      if (entries.length !== 1) return;
      const value: unknown = JSON.parse(decodeURIComponent(entries[0].slice(cookieName.length + 1)));
      if (!value || typeof value !== 'object') return;
      const cookie = value as Record<string, unknown>;
      const data = cookie.data as Record<string, unknown> | undefined;
      if (cookie.revision !== revision || !data || data.mode !== 'oriz-opt-in-v1' || data.purposes !== signature) return;
      if (!Array.isArray(cookie.categories) || cookie.categories.some((category: unknown) => typeof category !== 'string' || (category !== 'necessary' && !enabled.includes(category as ConsentPurpose)))) return;
      if (new Set(cookie.categories).size !== cookie.categories.length || !cookie.categories.includes('necessary')) return;
      const expiry = cookie.expirationTime;
      const timestamp = typeof cookie.lastConsentTimestamp === 'string' ? Date.parse(cookie.lastConsentTimestamp) : NaN;
      if (typeof expiry !== 'number' || !Number.isFinite(expiry) || expiry <= Date.now() || !Number.isFinite(timestamp) || timestamp > Date.now() || expiry > timestamp + maxAgeDays * 86_400_000 + 1000) return;
      return { categories: cookie.categories as string[], expirationTime: expiry };
    } catch {
      // Blocked cookie access and malformed storage are not affirmative permission.
      return;
    }
  }

  function refresh(): void {
    if (destroyed) return;
    clearTimeout(expiryTimer);
    const stored = persisted();
    let valid = false;
    try {
      const accepted = api?.getUserPreferences().acceptedCategories;
      valid = Boolean(!storageFailed && stored && api?.validConsent() && accepted &&
        accepted.length === stored.categories.length && accepted.every((category) => stored.categories.includes(category)));
    } catch { /* Storage denied. */ }
    publish(valid && stored ? immutableSnapshot(revision, stored.categories, true) : immutableSnapshot(revision));
    if (valid && stored) {
      // Browsers cap timeout delays at signed 32-bit milliseconds.
      expiryTimer = window.setTimeout(refresh, Math.min(stored.expirationTime - Date.now() + 1, 2_147_483_647));
    }
  }

  function recordChoice(): void {
    if (destroyed || !api) return;
    try {
      // A no-op metadata update is not a storage failure. refresh verifies the
      // persisted cookie against the current categories before granting consent.
      api.setCookieData({ value: { mode: 'oriz-opt-in-v1', purposes: signature } });
      storageFailed = false;
    } catch { storageFailed = true; }
    refresh();
  }

  function reopen(): void {
    if (!destroyed) api?.showPreferences();
  }

  function release(): void {
    clearTimeout(expiryTimer);
    button?.removeEventListener('click', reopen);
    button?.remove();
    button = undefined;
    doc?.removeEventListener('visibilitychange', refresh);
    doc?.defaultView?.removeEventListener('focus', refresh);
    if (doc && owners.get(doc) === identity) {
      // reset(false) removes UI/listeners without erasing the user's saved choice.
      api?.reset(false);
      owners.delete(doc);
    }
    api = undefined;
  }

  return {
    start(): Promise<void> {
      if (destroyed || typeof document === 'undefined' || typeof window === 'undefined') return Promise.resolve();
      if (pending) return pending;
      doc = document;
      if (owners.has(doc)) return Promise.reject(new Error('Only one consent controller may run per document'));
      owners.set(doc, identity);
      pending = (async () => {
        try {
          // Browser-only UI initialization must not evaluate during server imports.
          const loaded = await import('vanilla-cookieconsent');
          if (destroyed) return;
          api = loaded;
          if (!persisted()) api.eraseCookies(cookieName, '/');
          const categories: Parameters<CookieConsentApi['run']>[0]['categories'] = {
            necessary: { enabled: true, readOnly: true },
          };
          for (const purpose of enabled) categories[purpose] = { enabled: false };
          await api.run({
            mode: 'opt-in', revision, manageScriptTags: false, autoClearCookies: false,
            hideFromBots: false,
            cookie: { name: cookieName, domain: '', path: '/', secure: true, sameSite: 'Lax', expiresAfterDays: maxAgeDays, useLocalStorage: false },
            categories,
            guiOptions: {
              consentModal: { layout: 'box', position: 'bottom right', equalWeightButtons: true },
              preferencesModal: { layout: 'box', equalWeightButtons: true },
            },
            onFirstConsent: recordChoice,
            onConsent: refresh,
            onChange: recordChoice,
            language: {
              default: 'en',
              translations: {
                en: {
                  consentModal: {
                    title: 'Your privacy choices',
                    description: 'Optional cookies are off until you allow them. You can change your choices at any time using Cookie preferences.',
                    acceptAllBtn: 'Allow optional', acceptNecessaryBtn: 'Reject optional',
                    showPreferencesBtn: 'Choose purposes', footer,
                  },
                  preferencesModal: {
                    title: 'Cookie preferences', acceptAllBtn: 'Allow optional', acceptNecessaryBtn: 'Reject optional',
                    savePreferencesBtn: 'Save choices', closeIconLabel: 'Close preferences',
                    sections: [
                      { title: 'Necessary', description: 'Stores your privacy choices. Optional purposes are separate and off by default.', linkedCategory: 'necessary' },
                      ...enabled.map((purpose) => ({
                        title: { analytics: 'Analytics', recording: 'Session recording', advertising: 'Advertising' }[purpose],
                        description: {
                          analytics: 'Measure use of public pages when allowed.',
                          recording: 'Allow eligible public-page session recording when separately allowed.',
                          advertising: 'Allow advertising cookies when separately allowed.',
                        }[purpose],
                        linkedCategory: purpose,
                      })),
                    ],
                  },
                },
              },
            },
          });
          if (destroyed) return;
          button = doc!.createElement('button');
          button.type = 'button';
          button.className = 'oriz-consent-preferences';
          button.textContent = 'Cookie preferences';
          button.setAttribute('aria-haspopup', 'dialog');
          button.addEventListener('click', reopen);
          doc!.body.append(button);
          doc!.addEventListener('visibilitychange', refresh);
          doc!.defaultView?.addEventListener('focus', refresh);
          refresh();
        } catch (error) {
          release();
          publish(immutableSnapshot(revision));
          throw error;
        }
      })();
      return pending;
    },
    snapshot(): ConsentSnapshot { refresh(); return state; },
    subscribe(listener): () => void {
      if (destroyed) return () => {};
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    showPreferences: reopen,
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      release();
      publish(immutableSnapshot(revision));
      listeners.clear();
    },
  };
}
