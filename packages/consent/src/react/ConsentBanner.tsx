'use client';

import { type ReactElement, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { hasGlobalPrivacyControl } from '../choice.js';
import { applyGlobalPrivacyControl, onConsentOpen } from '../store.js';
import { useConsent } from './use-consent.js';

export interface ConsentBannerProps {
  /** Link to the privacy notice. */
  readonly privacyHref?: string;
  readonly title?: ReactNode;
  readonly description?: ReactNode;
  readonly acceptLabel?: ReactNode;
  readonly rejectLabel?: ReactNode;
  readonly privacyLabel?: ReactNode;
  /** Replaces the classes on the banner root. */
  readonly className?: string;
}

const BUTTON =
  'inline-flex h-9 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50';
const PRIMARY = `${BUTTON} bg-primary text-primary-foreground shadow-xs hover:bg-primary/90`;
const OUTLINE = `${BUTTON} border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50`;
const LINK =
  'rounded-sm text-sm font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50';
const ROOT =
  'fixed inset-x-4 bottom-4 z-50 mx-auto max-h-[calc(100svh-2rem)] max-w-xl overflow-y-auto rounded-xl border bg-background p-5 text-foreground shadow-lg sm:right-6 sm:left-auto sm:mx-0';

/**
 * Consent card fixed to the bottom of the screen (no modal, no layout shift). It is in the static HTML
 * with the `hidden` attribute, shows after hydration when no choice is stored, and hides after a choice.
 */
export function ConsentBanner({
  privacyHref = '/legal/privacy/',
  title = 'Your privacy choices',
  description = 'We count visits with Cloudflare Web Analytics, which sets no cookies. With your permission we also use analytics and session tools to learn which pages help.',
  acceptLabel = 'Accept',
  rejectLabel = 'Reject',
  privacyLabel = 'Privacy notice',
  className = ROOT,
}: ConsentBannerProps): ReactElement {
  const { choice, ready, accept, reject } = useConsent();
  const [open, setOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const id = useId();
  const headingId = `${id}-title`;
  const descriptionId = `${id}-description`;

  useEffect(() => {
    applyGlobalPrivacyControl();
  }, []);

  useEffect(
    () =>
      onConsentOpen(() => {
        const active = document.activeElement;
        returnFocus.current = active instanceof HTMLElement ? active : null;
        setOpen(true);
      }),
    [],
  );

  useEffect(() => {
    if (open) {
      headingRef.current?.focus();
    }
  }, [open]);

  // Global Privacy Control is handled as "reject" in an effect; never flash the banner for it.
  const visible = ready && (open || (choice === null && !hasGlobalPrivacyControl()));

  const choose = (save: () => unknown): void => {
    save();
    setOpen(false);
    const target = returnFocus.current;
    returnFocus.current = null;
    if (target?.isConnected) {
      target.focus();
    }
  };

  return (
    // A <section> with an accessible name is a `region` landmark, so no explicit role is needed.
    <section
      data-oriz-consent=""
      aria-labelledby={headingId}
      aria-describedby={descriptionId}
      hidden={!visible}
      className={className}
    >
      <h2 ref={headingRef} id={headingId} tabIndex={-1} className="text-base font-semibold">
        {title}
      </h2>
      <p id={descriptionId} className="mt-2 text-sm text-muted-foreground">
        {description}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className={PRIMARY} data-consent-accept="" onClick={() => choose(accept)}>
          {acceptLabel}
        </button>
        <button type="button" className={OUTLINE} data-consent-reject="" onClick={() => choose(reject)}>
          {rejectLabel}
        </button>
        <a href={privacyHref} className={`${LINK} ml-auto`}>
          {privacyLabel}
        </a>
      </div>
    </section>
  );
}
