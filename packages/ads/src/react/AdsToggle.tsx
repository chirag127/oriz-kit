'use client';

import { type ReactElement, type ReactNode, useId, useSyncExternalStore } from 'react';
import { readAdsOff, setAdsOff, subscribeAdsState } from '../state.js';

export interface AdsToggleProps {
  readonly label?: ReactNode;
  readonly description?: ReactNode;
  readonly className?: string;
  /** Called with the new value after the choice is saved. */
  readonly onChange?: (showAds: boolean) => void;
}

const getServerFalse = (): boolean => false;
const getAdsOff = (): boolean => readAdsOff();

/** Settings switch: "Show ads on this device". On by default; the choice lives in this browser only. */
export function AdsToggle({
  label = 'Show ads on this device',
  description = 'Ads help keep these tools free. This choice is saved in this browser only.',
  className = 'flex items-start gap-3',
  onChange,
}: AdsToggleProps): ReactElement {
  const id = useId();
  const descriptionId = `${id}-description`;
  const off = useSyncExternalStore(subscribeAdsState, getAdsOff, getServerFalse);

  return (
    <div className={className} data-oriz-ads-toggle="">
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="mt-0.5 size-4 accent-primary"
        checked={!off}
        aria-checked={!off}
        aria-describedby={description ? descriptionId : undefined}
        onChange={(event) => {
          const show = event.currentTarget.checked;
          setAdsOff(!show);
          onChange?.(show);
        }}
      />
      <div className="grid gap-1">
        <label htmlFor={id} className="text-sm font-medium leading-none">
          {label}
        </label>
        {description ? (
          <p id={descriptionId} className="m-0 text-sm text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
    </div>
  );
}
