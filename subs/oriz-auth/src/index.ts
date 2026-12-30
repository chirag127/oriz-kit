// Browser entry (`@chirag127/oriz-auth`): Firebase Auth (Spark) loaded only when needed.
// Public pages that never call these helpers ship no Firebase code.
import type { FirebaseOptions } from 'firebase/app';
import type { Auth, User } from 'firebase/auth';
import { AuthError, toAuthError } from './errors.js';

export { type EnvRecord, firebaseConfigFromEnv } from './config.js';
export { AuthError, BUSY_MESSAGE, friendlyAuthMessage, toAuthError } from './errors.js';

export type FirebaseConfig = FirebaseOptions;

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  /** Sign-in providers on the account, for example `google.com` or `password`. */
  providerIds: string[];
}

export const EMAIL_FOR_SIGN_IN_KEY = 'oriz-auth:email-for-sign-in';
/** Set while a user is signed in, so later page loads know to load Firebase. Holds no user data. */
export const SESSION_HINT_KEY = 'oriz-auth:signed-in';
const REDIRECT_PENDING_KEY = 'oriz-auth:redirect-pending';
const EMAIL_LINK_PARAMS = ['apiKey', 'oobCode', 'mode', 'lang', 'continueUrl', 'tenantId'];

type AuthModule = typeof import('firebase/auth');

interface Loaded {
  auth: Auth;
  mod: AuthModule;
}

type StorageKind = 'local' | 'session';

let config: FirebaseConfig | null = null;
let loading: Promise<Loaded> | null = null;
const emailLinkInFlight = new Map<string, Promise<AuthUser | null>>();

function storage(kind: StorageKind): Storage | null {
  try {
    return typeof window === 'undefined' ? null : kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function readItem(kind: StorageKind, key: string): string | null {
  try {
    return storage(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeItem(kind: StorageKind, key: string, value: string | null): void {
  try {
    const store = storage(kind);
    if (value === null) store?.removeItem(key);
    else store?.setItem(key, value);
  } catch {
    // Storage can be blocked; sign-in still works, only the convenience is lost.
  }
}

/** Stores the Firebase web config. Safe to call many times; the first config wins. Loads nothing. */
export function initAuth(firebaseConfig: FirebaseConfig): void {
  if (!firebaseConfig || typeof firebaseConfig !== 'object') throw new AuthError('auth/not-initialized');
  config ??= firebaseConfig;
}

async function loadAuth(): Promise<Loaded> {
  const cfg = config;
  if (!cfg) throw new AuthError('auth/not-initialized');
  if (!loading) {
    const attempt = (async (): Promise<Loaded> => {
      const [appMod, mod] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
      const app = appMod.getApps().find((a) => a.name === '[DEFAULT]') ?? appMod.initializeApp(cfg);
      return { auth: mod.getAuth(app), mod };
    })();
    loading = attempt;
    attempt.catch(() => {
      if (loading === attempt) loading = null;
    });
  }
  return loading;
}

/** Starts loading Firebase Auth (about 38 KB gzip). Call it when a sign-in panel appears, so the popup opens fast. */
export async function preloadAuth(): Promise<void> {
  try {
    await loadAuth();
  } catch (error) {
    throw toAuthError(error);
  }
}

/** The Firebase `Auth` instance, for code that needs the raw SDK. Loads Firebase. */
export async function getFirebaseAuth(): Promise<Auth> {
  return (await loadAuth()).auth;
}

/** True when an earlier visit left a signed-in hint, an email link is open, or a Google redirect is pending. */
export function hasSessionHint(): boolean {
  return readItem('local', SESSION_HINT_KEY) === '1';
}

export function hasPendingRedirect(): boolean {
  return readItem('session', REDIRECT_PENDING_KEY) === '1';
}

/** Cheap check (no Firebase) for a Firebase email sign-in link. */
export function isEmailLinkUrl(url: string): boolean {
  try {
    const params = new URL(url).searchParams;
    return params.has('oobCode') && (params.get('mode') === 'signIn' || params.has('apiKey'));
  } catch {
    return false;
  }
}

function toUser(user: User): AuthUser {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    emailVerified: user.emailVerified,
    providerIds: user.providerData.map((p) => p.providerId),
  };
}

function isMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  const data = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
  if (typeof data?.mobile === 'boolean' && data.mobile) return true;
  return /Android|iPhone|iPad|iPod|Mobile|IEMobile|Opera Mini/i.test(navigator.userAgent);
}

function errorCode(error: unknown): string {
  return typeof error === 'object' && error !== null && typeof (error as { code?: unknown }).code === 'string'
    ? (error as { code: string }).code
    : '';
}

export interface GoogleSignInOptions {
  /** Force the redirect flow. Defaults to redirect on mobile and popup elsewhere. */
  redirect?: boolean;
}

/**
 * Signs in with Google. Uses a popup and falls back to a full-page redirect when the popup is blocked
 * or on mobile. Resolves to the user after a popup, or `null` when the page is about to redirect.
 */
export async function signInWithGoogle(options: GoogleSignInOptions = {}): Promise<AuthUser | null> {
  let loaded: Loaded;
  try {
    loaded = await loadAuth();
  } catch (error) {
    throw toAuthError(error);
  }
  const { auth, mod } = loaded;
  const provider = new mod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const redirect = async (): Promise<null> => {
    writeItem('session', REDIRECT_PENDING_KEY, '1');
    try {
      await mod.signInWithRedirect(auth, provider);
    } catch (error) {
      writeItem('session', REDIRECT_PENDING_KEY, null);
      throw toAuthError(error);
    }
    return null;
  };

  if (options.redirect ?? isMobile()) return redirect();
  try {
    const credential = await mod.signInWithPopup(auth, provider);
    writeItem('local', SESSION_HINT_KEY, '1');
    return toUser(credential.user);
  } catch (error) {
    const code = errorCode(error);
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      return redirect();
    }
    throw toAuthError(error);
  }
}

/** Finishes a Google redirect sign-in. Loads Firebase only when a redirect is pending. */
export async function completeGoogleRedirect(): Promise<AuthUser | null> {
  if (!hasPendingRedirect()) return null;
  try {
    const { auth, mod } = await loadAuth();
    const result = await mod.getRedirectResult(auth);
    if (!result) return null;
    writeItem('local', SESSION_HINT_KEY, '1');
    return toUser(result.user);
  } catch (error) {
    throw toAuthError(error);
  } finally {
    writeItem('session', REDIRECT_PENDING_KEY, null);
  }
}

export interface RequestEmailLinkOptions {
  email: string;
  /** Token from the Turnstile widget. */
  turnstileToken: string;
  /** Full URL of the Worker route, for example `https://oriz-auth.example.workers.dev/auth/email-link`. */
  endpoint: string;
  /** Page the link opens. It must be on an allowed origin. Defaults to the current page without its hash. */
  continueUrl?: string;
  fetch?: typeof fetch;
}

/** Asks the Worker to email a sign-in link, then remembers the address on this device for completion. */
export async function requestEmailLink(options: RequestEmailLinkOptions): Promise<void> {
  const email = options.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new AuthError('invalid-email');
  if (!options.turnstileToken) throw new AuthError('captcha-failed');
  const continueUrl = options.continueUrl ?? window.location.href.split('#')[0] ?? window.location.href;
  const fetchFn = options.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  let response: Response;
  try {
    response = await fetchFn(options.endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, turnstileToken: options.turnstileToken, continueUrl }),
      credentials: 'omit',
    });
  } catch {
    throw new AuthError('auth/network-request-failed');
  }
  if (response.ok) {
    writeItem('local', EMAIL_FOR_SIGN_IN_KEY, email);
    return;
  }
  const data = (await response.json().catch(() => null)) as { error?: unknown } | null;
  throw new AuthError(typeof data?.error === 'string' ? data.error : `http-${response.status}`);
}

export interface CompleteEmailLinkOptions {
  /** Defaults to the current page URL. */
  url?: string;
  /** Asked when the link is opened on another device or browser. Defaults to `window.prompt`. */
  promptForEmail?: () => string | null | Promise<string | null>;
  /** Remove the link parameters from the address bar after sign-in. Default true when `url` is not given. */
  cleanUrl?: boolean;
}

function defaultPrompt(): string | null {
  return typeof window === 'undefined'
    ? null
    : window.prompt('Confirm the email address you used to ask for the sign-in link.');
}

function cleanLocation(): void {
  try {
    const url = new URL(window.location.href);
    for (const name of EMAIL_LINK_PARAMS) url.searchParams.delete(name);
    window.history.replaceState(window.history.state, '', url.toString());
  } catch {
    // Not fatal: the link is single-use anyway.
  }
}

/**
 * Completes sign-in when the page was opened from an email link. Returns `null` (and loads nothing)
 * when the URL is not an email link. Asks for the email if this device did not request the link.
 */
export async function completeEmailLinkSignIn(options: CompleteEmailLinkOptions = {}): Promise<AuthUser | null> {
  const url = options.url ?? (typeof window === 'undefined' ? '' : window.location.href);
  if (!isEmailLinkUrl(url)) return null;
  const existing = emailLinkInFlight.get(url);
  if (existing) return existing;
  const run = (async (): Promise<AuthUser | null> => {
    try {
      const { auth, mod } = await loadAuth();
      if (!mod.isSignInWithEmailLink(auth, url)) return null;
      let email = readItem('local', EMAIL_FOR_SIGN_IN_KEY);
      if (!email) email = ((await (options.promptForEmail ?? defaultPrompt)()) ?? '').trim() || null;
      if (!email) throw new AuthError('auth/missing-email');
      const credential = await mod.signInWithEmailLink(auth, email, url);
      writeItem('local', EMAIL_FOR_SIGN_IN_KEY, null);
      writeItem('local', SESSION_HINT_KEY, '1');
      if (options.cleanUrl ?? options.url === undefined) cleanLocation();
      return toUser(credential.user);
    } catch (error) {
      throw toAuthError(error);
    }
  })();
  emailLinkInFlight.set(url, run);
  run.catch(() => emailLinkInFlight.delete(url));
  return run;
}

export interface UserChangedOptions {
  /** Called when Firebase cannot load. The callback also gets `null` so the UI can leave its loading state. */
  onError?: (error: AuthError) => void;
}

/** Subscribes to sign-in state. Loads Firebase. Returns an unsubscribe function you can call at once. */
export function onUserChanged(callback: (user: AuthUser | null) => void, options: UserChangedOptions = {}): () => void {
  let cancelled = false;
  let unsubscribe: (() => void) | null = null;
  loadAuth().then(
    ({ auth, mod }) => {
      if (cancelled) return;
      unsubscribe = mod.onAuthStateChanged(auth, (user) => {
        writeItem('local', SESSION_HINT_KEY, user ? '1' : null);
        callback(user ? toUser(user) : null);
      });
    },
    (error: unknown) => {
      if (cancelled) return;
      options.onError?.(toAuthError(error));
      callback(null);
    },
  );
  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}

/** The current user's Firebase ID token, or `null` when signed out. Send it to Workers as a Bearer token. */
export async function getIdToken(forceRefresh = false): Promise<string | null> {
  if (!config) return null;
  try {
    const { auth } = await loadAuth();
    await auth.authStateReady();
    return (await auth.currentUser?.getIdToken(forceRefresh)) ?? null;
  } catch (error) {
    throw toAuthError(error);
  }
}

export async function signOut(): Promise<void> {
  writeItem('local', SESSION_HINT_KEY, null);
  if (!config) return;
  try {
    const { auth, mod } = await loadAuth();
    await mod.signOut(auth);
  } catch (error) {
    throw toAuthError(error);
  }
}
