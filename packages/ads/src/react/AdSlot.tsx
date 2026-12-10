'use client';

import { type CSSProperties, type ReactElement, useEffect, useRef, useState } from 'react';
import { useAds } from './AdsProvider.js';

export interface AdSlotProps {
  /** AdSense ad unit ID (data-ad-slot). */
  readonly slot: string;
  /** data-ad-format. Default "auto". */
  readonly format?: string;
  /** Space reserved in the static HTML so the page does not shift when the ad fills. Default 280 (px). */
  readonly minHeight?: CSSProperties['minHeight'];
  /** Visible label above the ad. Default "Advertisement". */
  readonly label?: string;
  readonly className?: string;
  /** How far outside the viewport to start filling. Default "200px 0px". */
  readonly rootMargin?: string;
}

const CLASSES = 'my-8 rounded-md border border-dashed p-3 text-center';

/**
 * A reserved, labelled ad area. Renders nothing when the global switch is off or outside an AdsProvider, and
 * is hidden when ads are off on this device. Fills only when near the viewport and after idle or interaction.
 * Place it below the main content, never above a tool.
 */
export function AdSlot({
  slot,
  format = 'auto',
  minHeight = 280,
  label = 'Advertisement',
  className = CLASSES,
  rootMargin = '200px 0px',
}: AdSlotProps): ReactElement | null {
  const ads = useAds();
  const ref = useRef<HTMLElement>(null);
  const pushed = useRef(false);
  const [near, setNear] = useState(false);
  const active = ads?.active ?? false;
  const requestScript = ads?.requestScript;
  const fill = Boolean(ads?.ready && near && slot);

  useEffect(() => {
    if (!active || near) return;
    const element = ref.current;
    if (!element) return;
    const Observer = typeof window.IntersectionObserver === 'function' ? window.IntersectionObserver : undefined;
    if (!Observer) {
      setNear(true);
      return;
    }
    const observer = new Observer(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [active, near, rootMargin]);

  useEffect(() => {
    if (fill) requestScript?.();
  }, [fill, requestScript]);

  useEffect(() => {
    if (!fill || pushed.current) return;
    pushed.current = true;
    window.adsbygoogle = window.adsbygoogle || [];
    window.adsbygoogle.push({});
  }, [fill]);

  if (!ads?.configured || !slot) {
    return null;
  }
  return (
    <aside
      ref={ref}
      data-oriz-ad-slot=""
      data-pagefind-ignore="all"
      aria-label={label}
      hidden={ads.mounted && !ads.active}
      className={className}
      style={{ minHeight }}
    >
      <p className="m-0 text-xs text-muted-foreground">{label}</p>
      {fill ? (
        <ins
          className="adsbygoogle"
          style={{ display: 'block' }}
          data-ad-client={ads.client}
          data-ad-slot={slot}
          data-ad-format={format}
          data-full-width-responsive="true"
        />
      ) : null}
    </aside>
  );
}
