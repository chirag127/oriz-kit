'use client';

import { AI_THIRD_PARTY_NOTICE } from '@chirag127/oriz-ai';
import { useEffect, useId, useRef } from 'react';

export const AI_CONSENT_TEXT =
  'AI features send what you type to an AI service you choose in Settings, or run it on this device. Some services may store or read prompts. Do not enter private data. You can change this any time in Settings.';

export interface AiConsentDialogProps {
  open: boolean;
  onAccept(): void;
  onDecline(): void;
  title?: string;
  text?: string;
}

/** The once-per-device AI consent dialog. Default classes are shadcn/ui tokens. */
export function AiConsentDialog({
  open,
  onAccept,
  onDecline,
  title = 'Use AI features?',
  text = AI_CONSENT_TEXT,
}: AiConsentDialogProps) {
  const titleId = useId();
  const textId = useId();
  const acceptRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    acceptRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDecline();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onDecline]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={textId}
        className="w-full max-w-md space-y-4 rounded-lg border bg-background p-6 text-foreground shadow-lg"
      >
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <p id={textId} className="text-sm text-muted-foreground">
          {text}
        </p>
        <p className="text-xs text-muted-foreground">{AI_THIRD_PARTY_NOTICE}</p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onDecline}
            className="inline-flex h-9 items-center rounded-md border bg-background px-4 text-sm font-medium hover:bg-accent"
          >
            No thanks
          </button>
          <button
            ref={acceptRef}
            type="button"
            onClick={onAccept}
            className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Allow AI
          </button>
        </div>
      </div>
    </div>
  );
}
