'use client';

import type { ReactElement, ReactNode } from 'react';
import type { TooltipContentProps } from '../ui/tooltip.js';
import { useTooltipModule } from './lazy-tooltip.js';

export interface LabelTooltipProps {
  /** Text shown in the tooltip. It repeats the control's accessible name; it does not replace it. */
  label: ReactNode;
  /** The control. It must forward its props and ref to a DOM element (a native element, `Button`, `next/link`). */
  children: ReactElement;
  side?: TooltipContentProps['side'];
  /** Hover delay in milliseconds before the tooltip opens. */
  delay?: number;
  /** Keep the trigger wiring but never open the tooltip. */
  disabled?: boolean;
  contentClassName?: string;
}

/**
 * Wraps one control with a Base UI tooltip that shows its label. Base UI loads in its own chunk after hydration;
 * until then the control renders on its own (it keeps its accessible name). Once loaded, the element tree stays the
 * same when `disabled` changes, so toggling it never remounts (or steals focus from) the control.
 */
export function LabelTooltip({
  label,
  children,
  side = 'bottom',
  delay = 400,
  disabled = false,
  contentClassName,
}: LabelTooltipProps) {
  const mod = useTooltipModule();
  if (!mod) return children;
  const { Tooltip, TooltipContent, TooltipTrigger } = mod;
  return (
    <Tooltip disabled={disabled}>
      <TooltipTrigger delay={delay} render={children} />
      <TooltipContent side={side} className={contentClassName}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
