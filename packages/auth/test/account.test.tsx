// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type FakeUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  providerData: Array<{ providerId: string }>;
};

const fb = vi.hoisted(() => ({
  listener: null as null | ((user: FakeUser | null) => void),
  signOut: vi.fn(async () => {}),
}));

vi.mock('firebase/app', () => ({ getApps: () => [], initializeApp: (options: unknown) => ({ options }) }));
vi.mock('firebase/auth', () => ({
  getAuth: () => ({ authStateReady: async () => {}, currentUser: null }),
  GoogleAuthProvider: class {
    setCustomParameters() {}
  },
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
  getRedirectResult: vi.fn(async () => null),
  isSignInWithEmailLink: () => false,
  signInWithEmailLink: vi.fn(),
  onAuthStateChanged: (_auth: unknown, cb: (user: FakeUser | null) => void) => {
    fb.listener = cb;
    return () => {};
  },
  signOut: fb.signOut,
}));

import { firebaseConfigFromEnv } from '../src/index.js';
import { AccountPanel, AuthProvider } from '../src/react/index.js';

const CONFIG = { apiKey: 'public-key', authDomain: 'demo.firebaseapp.com', projectId: 'demo-project' };
const PANEL = { turnstileSiteKey: '1x00000000000000000000AA', emailLinkEndpoint: 'https://w.example/auth/email-link' };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  window.localStorage.clear();
  fb.listener = null;
});
afterEach(() => container.remove());

describe('AccountPanel', () => {
  it('shows the sign-in panel when signed out', async () => {
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <AuthProvider firebaseConfig={CONFIG}>
          <AccountPanel {...PANEL} />
        </AuthProvider>,
      );
    });
    expect(container.textContent).toContain('Continue with Google');
    act(() => root.unmount());
  });

  it('shows the user and signs out', async () => {
    const onSignedOut = vi.fn();
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <AuthProvider firebaseConfig={CONFIG} eager>
          <AccountPanel {...PANEL} onSignedOut={onSignedOut} />
        </AuthProvider>,
      );
    });
    await vi.waitFor(() => expect(fb.listener).not.toBeNull());
    await act(async () => {
      fb.listener?.({
        uid: 'u1',
        email: 'person@example.com',
        displayName: 'Asha Rao',
        photoURL: null,
        emailVerified: true,
        providerData: [{ providerId: 'google.com' }],
      });
    });
    expect(container.textContent).toContain('Asha Rao');
    expect(container.textContent).toContain('person@example.com');
    expect(container.textContent).toContain('Google');
    expect(container.textContent).toContain('AR');
    const button = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Sign out');
    await act(async () => {
      button?.click();
    });
    expect(fb.signOut).toHaveBeenCalledTimes(1);
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
  });
});

describe('firebaseConfigFromEnv', () => {
  it('returns null when nothing is set', () => {
    expect(firebaseConfigFromEnv({})).toBeNull();
  });

  it('reads PUBLIC_FIREBASE_* and falls back to NEXT_PUBLIC_FIREBASE_*', () => {
    expect(
      firebaseConfigFromEnv({
        PUBLIC_FIREBASE_API_KEY: ' key ',
        PUBLIC_FIREBASE_AUTH_DOMAIN: 'demo.firebaseapp.com',
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo',
        PUBLIC_FIREBASE_APP_ID: '1:2:web:3',
      }),
    ).toEqual({ apiKey: 'key', authDomain: 'demo.firebaseapp.com', projectId: 'demo', appId: '1:2:web:3' });
  });

  it('throws on a partial config', () => {
    expect(() => firebaseConfigFromEnv({ PUBLIC_FIREBASE_API_KEY: 'key' })).toThrow(
      'PUBLIC_FIREBASE_AUTH_DOMAIN, PUBLIC_FIREBASE_PROJECT_ID',
    );
  });
});
