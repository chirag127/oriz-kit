'use client';

import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { type AuthError, toAuthError } from '../errors.js';
import { type AuthUser, preloadAuth, requestEmailLink, signInWithGoogle } from '../index.js';
import { useOptionalUser } from './auth-provider.js';
import { loadTurnstile, type TurnstileApi } from './turnstile.js';

export interface SignInPanelProps {
  /** Cloudflare Turnstile site key (public). */
  turnstileSiteKey?: string;
  /** Full URL of the Worker's `POST /auth/email-link` route. */
  emailLinkEndpoint?: string;
  /** Page the email link opens. Defaults to the current page. */
  continueUrl?: string;
  title?: string;
  description?: string;
  className?: string;
  onSignedIn?: (user: AuthUser) => void;
}

function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

const buttonBase =
  'inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 text-sm font-medium ' +
  'transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 ' +
  'disabled:pointer-events-none disabled:opacity-50';
const primaryButton = `${buttonBase} bg-primary text-primary-foreground shadow-xs hover:bg-primary/90`;
const outlineButton = `${buttonBase} border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground`;
const inputClass =
  'flex h-10 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs ' +
  'outline-none transition-[color,box-shadow] placeholder:text-muted-foreground md:text-sm ' +
  'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50';

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.96 10.96 0 0 0 12 1 11 11 0 0 0 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

/** Google first; the email link sits under a collapsible "Other options" with a lazily loaded Turnstile widget. */
export function SignInPanel({
  turnstileSiteKey,
  emailLinkEndpoint,
  continueUrl,
  title = 'Sign in',
  description = 'Sign-in is optional. It does not enable tracking or automatically sync your data.',
  className,
  onSignedIn,
}: SignInPanelProps) {
  const ctx = useOptionalUser();
  const activate = ctx?.activate;
  const siteKey = turnstileSiteKey?.trim();
  const endpoint = emailLinkEndpoint?.trim();
  const emailEnabled = Boolean(siteKey && endpoint);
  const ids = useId();
  const [busy, setBusy] = useState<'google' | 'email' | null>(null);
  const [error, setError] = useState<AuthError | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [captchaError, setCaptchaError] = useState(false);
  const widgetRef = useRef<HTMLDivElement>(null);
  const widget = useRef<{ api: TurnstileApi; id: string } | null>(null);

  // Warm Firebase so the Google popup opens inside the click's user activation window.
  useEffect(() => {
    activate?.();
    preloadAuth().catch(() => {});
  }, [activate]);

  useEffect(() => {
    if (!emailEnabled || !siteKey || !optionsOpen || sentTo) return;
    let live = true;
    loadTurnstile().then(
      (api) => {
        const container = widgetRef.current;
        if (!live || !container) return;
        const id = api.render(container, {
          sitekey: siteKey,
          theme: 'auto',
          size: 'flexible',
          action: 'email-link',
          callback: (value) => {
            setToken(value);
            setCaptchaError(false);
          },
          'expired-callback': () => setToken(''),
          'error-callback': () => {
            setToken('');
            setCaptchaError(true);
          },
        });
        if (id) widget.current = { api, id };
      },
      () => {
        if (live) setCaptchaError(true);
      },
    );
    return () => {
      live = false;
      if (widget.current) widget.current.api.remove(widget.current.id);
      widget.current = null;
      setToken('');
    };
  }, [emailEnabled, optionsOpen, sentTo, siteKey]);

  async function onGoogle() {
    setError(null);
    setBusy('google');
    try {
      const user = await signInWithGoogle();
      if (user) onSignedIn?.(user);
    } catch (e) {
      setError(toAuthError(e));
    } finally {
      setBusy(null);
    }
  }

  async function onEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!emailEnabled || !endpoint || !token) return;
    setError(null);
    setBusy('email');
    try {
      await requestEmailLink({
        email,
        turnstileToken: token,
        endpoint,
        ...(continueUrl ? { continueUrl } : {}),
      });
      setSentTo(email.trim());
    } catch (e) {
      setError(toAuthError(e));
      if (widget.current) widget.current.api.reset(widget.current.id);
      setToken('');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div
      className={cn(
        'flex w-full max-w-sm flex-col gap-6 rounded-xl border bg-card p-6 text-card-foreground shadow-sm',
        className,
      )}
    >
      <div className="flex flex-col gap-1.5">
        <h2 className="font-semibold leading-none">{title}</h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>

      <button type="button" className={primaryButton} onClick={onGoogle} disabled={busy !== null}>
        <GoogleIcon />
        {busy === 'google' ? 'Opening Google...' : 'Continue with Google'}
      </button>

      {emailEnabled ? <details
        className="group text-sm"
        onToggle={(event) => setOptionsOpen((event.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="cursor-pointer select-none rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50">
          Other options
        </summary>
        {sentTo ? (
          <p className="mt-4 text-sm" role="status">
            Check your inbox. We sent a sign-in link to <strong>{sentTo}</strong>. Open it in this browser to finish.
          </p>
        ) : (
          <form className="mt-4 flex flex-col gap-3" onSubmit={onEmail} noValidate>
            <label htmlFor={`${ids}-email`} className="text-sm font-medium leading-none">
              Email
            </label>
            <input
              id={`${ids}-email`}
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              required
              className={inputClass}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={busy !== null}
            />
            <div ref={widgetRef} className="min-h-[65px]" data-testid="turnstile" />
            {captchaError ? (
              <p className="text-sm text-muted-foreground">
                The security check could not load. Reload the page to try again.
              </p>
            ) : null}
            <button type="submit" className={outlineButton} disabled={busy !== null || !token || !email.trim()}>
              {busy === 'email' ? 'Sending...' : 'Email me a sign-in link'}
            </button>
          </form>
        )}
      </details> : null}

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error.message}
        </p>
      ) : null}
    </div>
  );
}
