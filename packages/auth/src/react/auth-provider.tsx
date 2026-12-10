'use client';

import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { AuthError } from '../errors.js';
import {
  type AuthUser,
  type CompleteEmailLinkOptions,
  completeEmailLinkSignIn,
  completeGoogleRedirect,
  type FirebaseConfig,
  hasPendingRedirect,
  hasSessionHint,
  initAuth,
  isEmailLinkUrl,
  onUserChanged,
} from '../index.js';

export type AuthStatus = 'loading' | 'signed-in' | 'signed-out';

export interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  /** The last sign-in error, with a message that is safe to show. */
  error: AuthError | null;
  /** Starts the Firebase listener (loads Firebase). The sign-in panel calls it. */
  activate: () => void;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  firebaseConfig: FirebaseConfig;
  children: ReactNode;
  /**
   * Load Firebase on mount even with no sign-in hint. Default false: Firebase loads only when the user
   * signed in before on this device, opens an email link, returns from a Google redirect, or opens the panel.
   */
  eager?: boolean;
  promptForEmail?: CompleteEmailLinkOptions['promptForEmail'];
}

export function AuthProvider({ firebaseConfig, children, eager = false, promptForEmail }: AuthProviderProps) {
  initAuth(firebaseConfig);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [error, setError] = useState<AuthError | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (eager || hasSessionHint() || hasPendingRedirect() || isEmailLinkUrl(window.location.href)) setActive(true);
    else setStatus((current) => (current === 'loading' ? 'signed-out' : current));
  }, [eager]);

  useEffect(() => {
    if (!active) return;
    let live = true;
    const fail = (e: AuthError) => {
      if (live) setError(e);
    };
    const unsubscribe = onUserChanged(
      (next) => {
        if (!live) return;
        setUser(next);
        setStatus(next ? 'signed-in' : 'signed-out');
      },
      { onError: fail },
    );
    completeGoogleRedirect().catch(fail);
    completeEmailLinkSignIn(promptForEmail ? { promptForEmail } : {}).catch(fail);
    return () => {
      live = false;
      unsubscribe();
    };
  }, [active, promptForEmail]);

  const activate = useCallback(() => setActive(true), []);
  const clearError = useCallback(() => setError(null), []);
  const value = useMemo<AuthContextValue>(
    () => ({ user, status, error, activate, clearError }),
    [user, status, error, activate, clearError],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Sign-in state from the nearest `AuthProvider`. */
export function useUser(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useUser must be used inside <AuthProvider>');
  return value;
}

/** Like `useUser`, but returns `null` outside a provider (used by the panel so it also works alone). */
export function useOptionalUser(): AuthContextValue | null {
  return useContext(AuthContext);
}
