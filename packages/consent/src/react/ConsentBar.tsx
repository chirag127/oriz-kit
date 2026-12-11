'use client';

import { type ReactElement, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { hasGlobalPrivacyControl } from '../choice.js';
import { CONSENT_UNSET_ATTRIBUTE, consentBarCss } from '../init.js';
import { applyGlobalPrivacyControl, onConsentOpen } from '../store.js';
import { useConsent } from './use-consent.js';

export interface ConsentBarProps {
  /**
   * False when the site loads no consent-gated tool (only the cookieless Cloudflare beacon): then nothing renders.
   * Pass `needsConsentBanner(config)`. Default true.
   */
  readonly needed?: boolean;
  /** Link to the privacy notice. Default `/privacy/`. */
  readonly privacyHref?: string;
  readonly title?: ReactNode;
  readonly description?: ReactNode;
  readonly acceptLabel?: ReactNode;
  readonly rejectLabel?: ReactNode;
  readonly privacyLabel?: ReactNode;
  /** Replaces the classes on the bar root. Do not set a `display` class; the bar's CSS controls it. */
  readonly className?: string;
}

const BUTTON =
  'inline-flex h-11 items-center justify-center gap-2 rounded-md px-3 text-base font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none';
const PRIMARY = `${BUTTON} bg-primary text-primary-foreground hover:bg-primary/90`;
const OUTLINE = `${BUTTON} border border-input bg-background hover:bg-accent hover:text-accent-foreground`;
const LINK =
  'inline-flex h-11 items-center rounded-sm px-1 text-base font-medium text-foreground underline underline-offset-4 outline-none hover:no-underline focus-visible:ring-[3px] focus-visible:ring-ring/50';
const ROOT = 'border-b bg-muted text-foreground';

/**
 * The consent bar. It sits in the page flow (put it at the top of the main content, under the header) and never
 * covers content: one line of text and one row of buttons. It is in the static HTML; the `consentInitScript` in
 * <head> decides before paint whether it shows, so nothing shifts. After Accept or Reject it never shows again on
 * this device, unless "Privacy choices" (`ConsentSettingsButton`) reopens it. Global Privacy Control counts as Reject.
 */
export function ConsentBar({
  needed = true,
  privacyHref = '/privacy/',
  title = 'Privacy choices.',
  description = 'Optional analytics help us improve pages. Cloudflare visit counts set no cookies.',
  acceptLabel = 'Accept',
  rejectLabel = 'Reject',
  privacyLabel = 'Privacy notice',
  className = ROOT,
}: ConsentBarProps): ReactElement | null {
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
    if (open) headingRef.current?.focus();
  }, [open]);

  // Once a choice exists (here, in another tab, or from Global Privacy Control), drop the head script's mark.
  useEffect(() => {
    if (ready && choice !== null) document.documentElement.removeAttribute(CONSENT_UNSET_ATTRIBUTE);
  }, [ready, choice]);

  if (!needed) return null;

  // Before hydration the CSS decides (from the head script's mark); after it, React does.
  const visible = open || (choice === null && !hasGlobalPrivacyControl());

  const choose = (save: () => unknown): void => {
    save();
    document.documentElement.removeAttribute(CONSENT_UNSET_ATTRIBUTE);
    setOpen(false);
    const target = returnFocus.current;
    returnFocus.current = null;
    if (target?.isConnected) target.focus();
  };

  return (
    <>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: constant CSS that shows the bar without a layout shift */}
      <style dangerouslySetInnerHTML={{ __html: consentBarCss }} />
      {/* A <section> with an accessible name is a `region` landmark, so no explicit role is needed. */}
      <section
        data-oriz-consent=""
        data-open={ready && visible ? '' : undefined}
        aria-labelledby={headingId}
        aria-describedby={descriptionId}
        hidden={ready ? !visible : undefined}
        className={className}
      >
        <div className="mx-auto flex max-w-screen-xl flex-wrap items-center gap-x-4 gap-y-0 px-4 py-1">
          <p className="min-w-0 flex-[1_1_20rem] text-sm leading-5">
            <span ref={headingRef} id={headingId} tabIndex={-1} className="font-semibold outline-none">
              {title}
            </span>{' '}
            <span id={descriptionId} className="text-muted-foreground">
              {description}
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={PRIMARY} data-consent-accept="" onClick={() => choose(accept)}>
              {acceptLabel}
            </button>
            <button type="button" className={OUTLINE} data-consent-reject="" onClick={() => choose(reject)}>
              {rejectLabel}
            </button>
            <a href={privacyHref} className={LINK}>
              {privacyLabel}
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
