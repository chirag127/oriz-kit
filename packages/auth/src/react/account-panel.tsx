'use client';

import { useState } from 'react';
import { type AuthError, toAuthError } from '../errors.js';
import { signOut } from '../index.js';
import { useUser } from './auth-provider.js';
import { SignInPanel, type SignInPanelProps } from './sign-in-panel.js';

export interface AccountPanelProps extends Omit<SignInPanelProps, 'className'> {
  className?: string;
  onSignedOut?: () => void;
}

function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

const PROVIDER_NAMES = new Map<string, string>([
  ['google.com', 'Google'],
  ['emailLink', 'Email link'],
  ['password', 'Email'],
]);

function initials(name: string | null, email: string | null): string {
  const source = (name || email || '?').trim();
  const words = source.split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}` : source.slice(0, 2);
  return letters.toUpperCase();
}

/**
 * The /account/ card (shadcn Card look): the sign-in panel when signed out, otherwise the user's
 * name, email, sign-in method and a sign-out button. Must sit inside `<AuthProvider>`.
 */
export function AccountPanel({ className, onSignedOut, ...signIn }: AccountPanelProps) {
  const { user, status, error: providerError } = useUser();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthError | null>(null);

  if (status === 'loading') {
    return (
      <div
        className={cn('flex w-full max-w-sm flex-col gap-4 rounded-xl border bg-card p-6 shadow-sm', className)}
        aria-busy="true"
      >
        <div className="h-4 w-24 animate-pulse rounded-md bg-muted" />
        <div className="h-10 w-full animate-pulse rounded-md bg-muted" />
      </div>
    );
  }

  if (!user) return <SignInPanel {...signIn} {...(className ? { className } : {})} />;

  async function onSignOut() {
    setError(null);
    setBusy(true);
    try {
      await signOut();
      onSignedOut?.();
    } catch (e) {
      setError(toAuthError(e));
    } finally {
      setBusy(false);
    }
  }

  const methods = user.providerIds.map((id) => PROVIDER_NAMES.get(id) ?? id).join(', ') || 'Email link';
  const shown = error ?? providerError;

  return (
    <div
      className={cn(
        'flex w-full max-w-sm flex-col gap-6 rounded-xl border bg-card p-6 text-card-foreground shadow-sm',
        className,
      )}
    >
      <div className="flex items-center gap-4">
        <span className="relative flex size-10 shrink-0 overflow-hidden rounded-full bg-muted">
          {user.photoURL ? (
            <img src={user.photoURL} alt="" className="aspect-square size-full" referrerPolicy="no-referrer" />
          ) : (
            <span className="flex size-full items-center justify-center text-sm text-muted-foreground">
              {initials(user.displayName, user.email)}
            </span>
          )}
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="truncate font-semibold leading-none">{user.displayName || user.email || 'Signed in'}</h2>
          {user.email && user.displayName ? (
            <p className="truncate text-sm text-muted-foreground">{user.email}</p>
          ) : null}
        </div>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted-foreground">Signed in with</dt>
        <dd>{methods}</dd>
      </dl>
      <button
        type="button"
        onClick={onSignOut}
        disabled={busy}
        className="inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-md border bg-background px-4 text-sm font-medium shadow-xs transition-all outline-none hover:bg-accent hover:text-accent-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50"
      >
        {busy ? 'Signing out...' : 'Sign out'}
      </button>
      {shown ? (
        <p className="text-sm text-destructive" role="alert">
          {shown.message}
        </p>
      ) : null}
    </div>
  );
}
