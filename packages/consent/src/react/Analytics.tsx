'use client';

import { type ReactElement, useEffect } from 'react';
import { applyConsent, CLOUDFLARE_BEACON_URL } from '../gate.js';
import { applyGlobalPrivacyControl } from '../store.js';
import { useConsent } from './use-consent.js';

export interface AnalyticsProps {
  /** Cloudflare Web Analytics token. Cookieless, so the beacon is always rendered when set. */
  readonly cloudflareToken?: string | undefined;
  /** GA4 measurement ID. Loads only after the visitor accepts. */
  readonly ga4Id?: string | undefined;
  /** Microsoft Clarity project ID. Loads only after the visitor accepts. */
  readonly clarityId?: string | undefined;
  /** PostHog project. Loads from the PostHog CDN only after the visitor accepts. */
  readonly posthog?: { readonly key: string; readonly host: string } | undefined;
}

/**
 * Renders the Cloudflare Web Analytics beacon into the static HTML and loads GA4, Clarity and PostHog in
 * the browser only after an "accept" choice. Later choices load or disable them again.
 */
export function Analytics({ cloudflareToken, ga4Id, clarityId, posthog }: AnalyticsProps): ReactElement | null {
  const { choice } = useConsent();
  const posthogKey = posthog?.key;
  const posthogHost = posthog?.host;

  useEffect(() => {
    applyGlobalPrivacyControl();
  }, []);

  useEffect(() => {
    if (!choice) {
      return;
    }
    applyConsent(choice, {
      gaId: ga4Id,
      clarityId,
      posthog: posthogKey && posthogHost ? { key: posthogKey, host: posthogHost } : undefined,
    });
  }, [choice, ga4Id, clarityId, posthogKey, posthogHost]);

  if (!cloudflareToken) {
    return null;
  }
  return <script defer src={CLOUDFLARE_BEACON_URL} data-cf-beacon={JSON.stringify({ token: cloudflareToken })} />;
}
