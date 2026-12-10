// Wires plain HTML consent banner markup that uses the data attributes below (no framework).
// React and Next.js apps use <ConsentBanner /> and <Analytics /> from `@chirag127/consent` instead.
// Ported from the inline script in oriz-in src/components/ConsentBanner.astro.
import {
  CONSENT_EVENT,
  CONSENT_OPEN_EVENT,
  CONSENT_STORAGE_KEY,
  type ConsentChoice,
  type ConsentFlags,
  createConsentChoice,
  getSafeStorage,
  hasGlobalPrivacyControl,
  readConsent,
  writeConsent,
} from './choice.js';
import { type AnalyticsConfig, applyConsent, needsConsentBanner } from './gate.js';

export interface ConsentBannerOptions {
  /** The banner element. It must carry the `hidden` attribute until the script decides to show it. */
  readonly root: HTMLElement;
  readonly config: AnalyticsConfig;
  /** Show the banner when no choice is stored. Defaults to true when GA4, Clarity or PostHog is configured. */
  readonly needsBanner?: boolean;
  readonly storage?: Storage | undefined;
  readonly storageKey?: string;
  readonly doc?: Document;
  readonly navigator?: Navigator | undefined;
  readonly savedMessage?: string;
}

export interface ConsentBannerHandle {
  /** Shows the banner again with the stored choice filled in (for a "Privacy choices" footer link). */
  open(): void;
  /** Current stored or applied choice. */
  current(): ConsentChoice | null;
  destroy(): void;
}

const CHOICE_FIELDS = ['analytics', 'behaviour', 'surveys', 'adsOptOut'] as const;

export function initConsentBanner(options: ConsentBannerOptions): ConsentBannerHandle {
  const { root, config } = options;
  const doc = options.doc ?? root.ownerDocument;
  const storage = 'storage' in options ? options.storage : getSafeStorage();
  const key = options.storageKey ?? CONSENT_STORAGE_KEY;
  const needsBanner = options.needsBanner ?? needsConsentBanner(config);
  const status = root.querySelector<HTMLElement>('[data-consent-status]');
  const cleanups: Array<() => void> = [];

  const box = (name: (typeof CHOICE_FIELDS)[number]): HTMLInputElement | null =>
    root.querySelector<HTMLInputElement>(`input[data-consent-choice="${name}"]`);

  const fill = (choice: ConsentChoice | null): void => {
    for (const name of CHOICE_FIELDS) {
      const input = box(name);
      if (input) {
        input.checked = choice?.[name] ?? false;
      }
    }
  };

  let current = readConsent(storage, key);

  const save = (flags: ConsentFlags): void => {
    const choice = createConsentChoice(flags);
    writeConsent(choice, storage, key);
    current = choice;
    applyConsent(choice, config);
    doc.dispatchEvent(new CustomEvent<ConsentChoice>(CONSENT_EVENT, { detail: choice }));
    if (status) {
      status.textContent = options.savedMessage ?? 'Your privacy choices are saved.';
    }
    root.hidden = true;
  };

  const on = (selector: string, handler: () => void, scope: ParentNode = root): void => {
    for (const element of scope.querySelectorAll(selector)) {
      element.addEventListener('click', handler);
      cleanups.push(() => element.removeEventListener('click', handler));
    }
  };

  // Global Privacy Control counts as "reject": nothing optional loads and ads are opted out.
  if (!current && hasGlobalPrivacyControl(options.navigator)) {
    current = createConsentChoice({ adsOptOut: true });
    writeConsent(current, storage, key);
  }

  if (current) {
    applyConsent(current, config);
  } else if (needsBanner) {
    root.hidden = false;
  }

  on('[data-consent-accept]', () => save({ analytics: true, behaviour: true, surveys: true, adsOptOut: false }));
  on('[data-consent-reject]', () => save({ adsOptOut: true }));
  on('[data-consent-save]', () => {
    const flags: Record<string, boolean> = {};
    for (const name of CHOICE_FIELDS) {
      flags[name] = box(name)?.checked ?? false;
    }
    save(flags);
  });

  const open = (): void => {
    fill(readConsent(storage, key) ?? current);
    root.hidden = false;
    const heading = root.querySelector<HTMLElement>('h2');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus();
    }
  };
  on('[data-consent-open]', open, doc);
  doc.addEventListener(CONSENT_OPEN_EVENT, open);
  cleanups.push(() => doc.removeEventListener(CONSENT_OPEN_EVENT, open));

  return {
    open,
    current: () => current,
    destroy: () => {
      for (const cleanup of cleanups) {
        cleanup();
      }
      cleanups.length = 0;
    },
  };
}
