// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fb = vi.hoisted(() => {
  const auth = {
    currentUser: null as null | { getIdToken: (force?: boolean) => Promise<string> },
    authStateReady: async () => {},
  };
  return {
    auth,
    getApps: vi.fn(() => [] as Array<{ name: string }>),
    initializeApp: vi.fn((options: unknown) => ({ name: '[DEFAULT]', options })),
    getAuth: vi.fn(() => auth),
    setCustomParameters: vi.fn(),
    signInWithPopup: vi.fn(),
    signInWithRedirect: vi.fn(),
    getRedirectResult: vi.fn(),
    isSignInWithEmailLink: vi.fn(),
    signInWithEmailLink: vi.fn(),
    onAuthStateChanged: vi.fn(),
    signOut: vi.fn(),
  };
});

vi.mock('firebase/app', () => ({ getApps: fb.getApps, initializeApp: fb.initializeApp }));
vi.mock('firebase/auth', () => ({
  getAuth: fb.getAuth,
  GoogleAuthProvider: class {
    setCustomParameters = fb.setCustomParameters;
  },
  signInWithPopup: fb.signInWithPopup,
  signInWithRedirect: fb.signInWithRedirect,
  getRedirectResult: fb.getRedirectResult,
  isSignInWithEmailLink: fb.isSignInWithEmailLink,
  signInWithEmailLink: fb.signInWithEmailLink,
  onAuthStateChanged: fb.onAuthStateChanged,
  signOut: fb.signOut,
}));

type AuthModule = typeof import('../src/index.js');
let auth: AuthModule;

const CONFIG = {
  apiKey: 'public-key',
  authDomain: 'demo.firebaseapp.com',
  projectId: 'demo-project',
  appId: '1:2:web:3',
};
const LINK = 'https://app.example/account?apiKey=public-key&oobCode=CODE&mode=signIn&lang=en';

function firebaseUser(uid = 'u1') {
  return {
    uid,
    email: 'person@example.com',
    displayName: 'Person',
    photoURL: null,
    emailVerified: true,
    providerData: [{ providerId: 'google.com' }],
  };
}

beforeEach(async () => {
  vi.clearAllMocks();
  fb.auth.currentUser = null;
  fb.getApps.mockReturnValue([]);
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.resetModules();
  auth = await import('../src/index.js');
});

describe('lazy loading', () => {
  it('initAuth and the cheap helpers load no Firebase code', async () => {
    auth.initAuth(CONFIG);
    expect(auth.isEmailLinkUrl(LINK)).toBe(true);
    expect(auth.isEmailLinkUrl('https://app.example/account')).toBe(false);
    await expect(auth.completeEmailLinkSignIn({ url: 'https://app.example/' })).resolves.toBeNull();
    await expect(auth.completeGoogleRedirect()).resolves.toBeNull();
    expect(fb.initializeApp).not.toHaveBeenCalled();
    expect(fb.getAuth).not.toHaveBeenCalled();
  });

  it('initializes the app once on first use', async () => {
    auth.initAuth(CONFIG);
    await auth.preloadAuth();
    await auth.preloadAuth();
    expect(fb.initializeApp).toHaveBeenCalledTimes(1);
    expect(fb.initializeApp).toHaveBeenCalledWith(CONFIG);
  });

  it('fails with a friendly error before initAuth', async () => {
    await expect(auth.signInWithGoogle()).rejects.toMatchObject({
      code: 'auth/not-initialized',
      message: 'Sign-in is not set up for this site yet.',
    });
  });
});

describe('signInWithGoogle', () => {
  beforeEach(() => auth.initAuth(CONFIG));

  it('uses a popup and returns the user', async () => {
    fb.signInWithPopup.mockResolvedValue({ user: firebaseUser() });
    const user = await auth.signInWithGoogle();
    expect(user).toEqual({
      uid: 'u1',
      email: 'person@example.com',
      displayName: 'Person',
      photoURL: null,
      emailVerified: true,
      providerIds: ['google.com'],
    });
    expect(fb.setCustomParameters).toHaveBeenCalledWith({ prompt: 'select_account' });
    expect(fb.signInWithRedirect).not.toHaveBeenCalled();
    expect(auth.hasSessionHint()).toBe(true);
  });

  it('falls back to a redirect when the popup is blocked', async () => {
    fb.signInWithPopup.mockRejectedValue({ code: 'auth/popup-blocked' });
    fb.signInWithRedirect.mockResolvedValue(undefined);
    await expect(auth.signInWithGoogle()).resolves.toBeNull();
    expect(fb.signInWithRedirect).toHaveBeenCalledTimes(1);
    expect(auth.hasPendingRedirect()).toBe(true);
  });

  it('uses a redirect when asked (or on mobile)', async () => {
    fb.signInWithRedirect.mockResolvedValue(undefined);
    await auth.signInWithGoogle({ redirect: true });
    expect(fb.signInWithPopup).not.toHaveBeenCalled();
    expect(fb.signInWithRedirect).toHaveBeenCalledTimes(1);
  });

  it('maps a closed popup to a friendly message', async () => {
    fb.signInWithPopup.mockRejectedValue({ code: 'auth/popup-closed-by-user', message: 'Firebase: Error (x).' });
    await expect(auth.signInWithGoogle()).rejects.toMatchObject({
      name: 'AuthError',
      code: 'auth/popup-closed-by-user',
      message: 'Sign-in was cancelled.',
    });
  });

  it('maps quota errors to the busy message', async () => {
    fb.signInWithPopup.mockRejectedValue({ code: 'auth/internal-error', message: 'RESOURCE_EXHAUSTED: quota' });
    const error = await auth.signInWithGoogle().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(auth.AuthError);
    expect((error as InstanceType<AuthModule['AuthError']>).message).toBe(auth.BUSY_MESSAGE);
    expect((error as InstanceType<AuthModule['AuthError']>).isBusy).toBe(true);
    expect(auth.BUSY_MESSAGE).toBe('Sign-in is busy, try later; the app still works on this device.');
  });

  it('completes a pending redirect', async () => {
    fb.signInWithRedirect.mockResolvedValue(undefined);
    await auth.signInWithGoogle({ redirect: true });
    fb.getRedirectResult.mockResolvedValue({ user: firebaseUser('u2') });
    await expect(auth.completeGoogleRedirect()).resolves.toMatchObject({ uid: 'u2' });
    expect(auth.hasPendingRedirect()).toBe(false);
  });
});

describe('requestEmailLink', () => {
  const endpoint = 'https://oriz-auth.example.workers.dev/auth/email-link';

  it('posts to the Worker and stores the email for completion', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('{"ok":true}', { status: 202 }));
    await auth.requestEmailLink({
      email: ' person@example.com ',
      turnstileToken: 'tt',
      endpoint,
      continueUrl: 'https://app.example/account',
      fetch: fetchMock,
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(endpoint);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      email: 'person@example.com',
      turnstileToken: 'tt',
      continueUrl: 'https://app.example/account',
    });
    expect(window.localStorage.getItem(auth.EMAIL_FOR_SIGN_IN_KEY)).toBe('person@example.com');
    expect(fb.initializeApp).not.toHaveBeenCalled();
  });

  it('turns Worker errors into friendly messages', async () => {
    const limited = vi.fn<typeof fetch>(async () => new Response('{"error":"rate-limited"}', { status: 429 }));
    await expect(
      auth.requestEmailLink({ email: 'a@example.com', turnstileToken: 't', endpoint, fetch: limited }),
    ).rejects.toMatchObject({ code: 'rate-limited', message: 'Too many requests. Wait a minute and try again.' });
    const busy = vi.fn<typeof fetch>(async () => new Response('{"error":"busy"}', { status: 503 }));
    await expect(
      auth.requestEmailLink({ email: 'a@example.com', turnstileToken: 't', endpoint, fetch: busy }),
    ).rejects.toMatchObject({ message: auth.BUSY_MESSAGE });
    expect(window.localStorage.getItem(auth.EMAIL_FOR_SIGN_IN_KEY)).toBeNull();
  });

  it('checks the email and token before calling the Worker', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    await expect(
      auth.requestEmailLink({ email: 'nope', turnstileToken: 't', endpoint, fetch: fetchMock }),
    ).rejects.toMatchObject({ code: 'invalid-email' });
    await expect(
      auth.requestEmailLink({ email: 'a@example.com', turnstileToken: '', endpoint, fetch: fetchMock }),
    ).rejects.toMatchObject({ code: 'captcha-failed' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('completeEmailLinkSignIn', () => {
  beforeEach(() => auth.initAuth(CONFIG));

  it('signs in with the stored email and clears it', async () => {
    window.localStorage.setItem(auth.EMAIL_FOR_SIGN_IN_KEY, 'person@example.com');
    fb.isSignInWithEmailLink.mockReturnValue(true);
    fb.signInWithEmailLink.mockResolvedValue({ user: firebaseUser('u3') });
    await expect(auth.completeEmailLinkSignIn({ url: LINK })).resolves.toMatchObject({ uid: 'u3' });
    expect(fb.signInWithEmailLink).toHaveBeenCalledWith(fb.auth, 'person@example.com', LINK);
    expect(window.localStorage.getItem(auth.EMAIL_FOR_SIGN_IN_KEY)).toBeNull();
    expect(auth.hasSessionHint()).toBe(true);
  });

  it('asks for the email when the link opens on another device', async () => {
    fb.isSignInWithEmailLink.mockReturnValue(true);
    fb.signInWithEmailLink.mockResolvedValue({ user: firebaseUser() });
    const promptForEmail = vi.fn(async () => 'typed@example.com');
    await auth.completeEmailLinkSignIn({ url: LINK, promptForEmail });
    expect(promptForEmail).toHaveBeenCalledTimes(1);
    expect(fb.signInWithEmailLink).toHaveBeenCalledWith(fb.auth, 'typed@example.com', LINK);
  });

  it('fails with a friendly error when no email is given', async () => {
    fb.isSignInWithEmailLink.mockReturnValue(true);
    await expect(auth.completeEmailLinkSignIn({ url: LINK, promptForEmail: () => null })).rejects.toMatchObject({
      code: 'auth/missing-email',
    });
    expect(fb.signInWithEmailLink).not.toHaveBeenCalled();
  });

  it('maps an expired link', async () => {
    window.localStorage.setItem(auth.EMAIL_FOR_SIGN_IN_KEY, 'person@example.com');
    fb.isSignInWithEmailLink.mockReturnValue(true);
    fb.signInWithEmailLink.mockRejectedValue({ code: 'auth/invalid-action-code' });
    await expect(auth.completeEmailLinkSignIn({ url: LINK })).rejects.toMatchObject({
      message: 'This sign-in link has expired or was already used. Ask for a new one.',
    });
  });
});

describe('session helpers', () => {
  beforeEach(() => auth.initAuth(CONFIG));

  it('onUserChanged forwards users and can unsubscribe', async () => {
    const unsubscribeFirebase = vi.fn();
    fb.onAuthStateChanged.mockImplementation((_auth: unknown, cb: (user: unknown) => void) => {
      cb(firebaseUser('u4'));
      return unsubscribeFirebase;
    });
    const seen: Array<string | null> = [];
    const stop = auth.onUserChanged((user) => seen.push(user?.uid ?? null));
    await vi.waitFor(() => expect(seen).toEqual(['u4']));
    stop();
    expect(unsubscribeFirebase).toHaveBeenCalledTimes(1);
  });

  it('getIdToken returns the current token or null', async () => {
    await expect(auth.getIdToken()).resolves.toBeNull();
    const getIdToken = vi.fn(async () => 'id-token');
    fb.auth.currentUser = { getIdToken };
    await expect(auth.getIdToken(true)).resolves.toBe('id-token');
    expect(getIdToken).toHaveBeenCalledWith(true);
  });

  it('signOut clears the hint and signs out of Firebase', async () => {
    window.localStorage.setItem(auth.SESSION_HINT_KEY, '1');
    fb.signOut.mockResolvedValue(undefined);
    await auth.signOut();
    expect(fb.signOut).toHaveBeenCalledWith(fb.auth);
    expect(auth.hasSessionHint()).toBe(false);
  });
});
