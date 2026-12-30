'use client';

import type { AiClient, ChatMessage, Privacy } from '@chirag127/oriz-ai';
import { useRef, useState } from 'react';
import { AiConsentDialog } from './consent-dialog.js';
import { useAiConsent } from './hooks.js';

export interface AiAssistProps {
  client: Pick<AiClient, 'chat'>;
  /** What the AI should do, for example "Suggest a short headline for this text". */
  instruction: string;
  /** The current value of the field next to the button. */
  value: string;
  /** Called with the AI answer, to fill the field. Streams: called with the growing text. */
  onFill(text: string): void;
  label?: string;
  /** Use `local` for personal data: only on-device AI may answer. */
  privacy?: Privacy;
  disabled?: boolean;
  className?: string;
  /** Overrides where the consent flag is stored (tests). */
  storage?: Storage;
}

/** A small button that asks the AI and fills the field next to it. Asks for AI consent once per device. */
export function AiAssist({
  client,
  instruction,
  value,
  onFill,
  label = 'AI assist',
  privacy,
  disabled,
  className = 'inline-flex h-9 items-center gap-1 rounded-md border bg-background px-3 text-sm font-medium hover:bg-accent disabled:opacity-50',
  storage,
}: AiAssistProps) {
  const consent = useAiConsent(storage);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const abort = useRef<AbortController | null>(null);

  const run = async () => {
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setBusy(true);
    setError(undefined);
    const messages: ChatMessage[] = [
      { role: 'system', content: `${instruction} Reply with the result only.` },
      { role: 'user', content: value },
    ];
    try {
      let text = '';
      for await (const d of client.chat({ messages, signal: ctl.signal, ...(privacy && { privacy }) })) {
        text += d.content;
        onFill(text.trim());
      }
    } catch (err) {
      if (!ctl.signal.aborted) setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (abort.current === ctl) setBusy(false);
    }
  };

  const onClick = () => {
    if (busy) {
      abort.current?.abort();
      setBusy(false);
      return;
    }
    if (consent.granted) void run();
    else setAsking(true);
  };

  return (
    <>
      <button type="button" onClick={onClick} disabled={disabled} aria-busy={busy} className={className}>
        {busy ? 'Stop' : label}
      </button>
      {error && (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      )}
      <AiConsentDialog
        open={asking}
        onAccept={() => {
          consent.accept();
          setAsking(false);
          void run();
        }}
        onDecline={() => {
          consent.decline();
          setAsking(false);
        }}
      />
    </>
  );
}
