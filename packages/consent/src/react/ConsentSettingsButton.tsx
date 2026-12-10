'use client';

import type { ButtonHTMLAttributes, ReactElement } from 'react';
import { openConsentSettings } from '../store.js';

export type ConsentSettingsButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'>;

const CLASSES =
  'rounded-sm text-sm underline-offset-4 hover:underline outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50';

/** Reopens the consent banner. Put it in the footer, for example as "Privacy choices". */
export function ConsentSettingsButton({
  children = 'Privacy choices',
  className = CLASSES,
  onClick,
  ...rest
}: ConsentSettingsButtonProps): ReactElement {
  return (
    <button
      type="button"
      className={className}
      data-consent-open=""
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) {
          openConsentSettings();
        }
      }}
      {...rest}
    >
      {children}
    </button>
  );
}
