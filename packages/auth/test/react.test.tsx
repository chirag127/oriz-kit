// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fb = vi.hoisted(() => ({
  signInWithPopup: vi.fn(),
  onAuthStateChanged: vi.fn(() => () => {}),
}));

vi.mock('firebase/app', () => ({ getApps: () => [], initializeApp: (options: unknown) => ({ options }) }));
vi.mock('firebase/auth', () => ({
  getAuth: () => ({}),
  GoogleAuthProvider: class {
    setCustomParameters() {}
  },
  signInWithPopup: fb.signInWithPopup,
  signInWithRedirect: vi.fn(),
  getRedirectResult: vi.fn(async () => null),
  isSignInWithEmailLink: () => false,
  signInWithEmailLink: vi.fn(),
  onAuthStateChanged: fb.onAuthStateChanged,
  signOut: vi.fn(),
}));

import { AuthProvider, SignInPanel, useUser } from '../src/react/index.js';
import { loadTurnstile, TURNSTILE_SCRIPT_URL } from '../src/react/turnstile.js';

const CONFIG = { apiKey: 'public-key', projectId: 'demo-project' };
const PANEL = { turnstileSiteKey: '1x00000000000000000000AA', emailLinkEndpoint: 'https://w.example/auth/email-link' };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  window.localStorage.clear();
});
afterEach(() => {
  container.remove();
  document.head.innerHTML = '';
  delete (window as { turnstile?: unknown }).turnstile;
});

describe('SignInPanel', () => {
  it('renders Google first and the email link under Other options', () => {
    const html = renderToString(
      <AuthProvider firebaseConfig={CONFIG}>
        <SignInPanel {...PANEL} />
      </AuthProvider>,
    );
    const google = html.indexOf('Continue with Google');
    const other = html.indexOf('Other options');
    expect(google).toBeGreaterThan(-1);
    expect(other).toBeGreaterThan(google);
    expect(html).toContain('<details');
    expect(html).toContain('Email me a sign-in link');
    expect(html).not.toContain('challenges.cloudflare.com');
  });

  it('signs in with Google on click and does not load Turnstile until Other options opens', async () => {
    fb.signInWithPopup.mockResolvedValue({
      user: { uid: 'u1', email: null, displayName: null, photoURL: null, emailVerified: false, providerData: [] },
    });
    const onSignedIn = vi.fn();
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <AuthProvider firebaseConfig={CONFIG}>
          <SignInPanel {...PANEL} onSignedIn={onSignedIn} />
        </AuthProvider>,
      );
    });
    expect(document.querySelector('script[src*="turnstile"]')).toBeNull();
    const button = [...container.querySelectorAll('button')].find((b) => b.textContent?.includes('Google'));
    await act(async () => {
      button?.click();
    });
    await vi.waitFor(() => expect(onSignedIn).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1' })));
    expect(fb.signInWithPopup).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
  });
});

function Probe() {
  useUser();
  return null;
}

describe('useUser', () => {
  it('throws outside AuthProvider', () => {
    expect(() => renderToString(<Probe />)).toThrow('inside <AuthProvider>');
  });
});

describe('loadTurnstile', () => {
  it('adds the script once and resolves with the API', async () => {
    const pending = loadTurnstile();
    const again = loadTurnstile();
    const scripts = document.querySelectorAll('script');
    expect(scripts).toHaveLength(1);
    expect(scripts[0]?.getAttribute('src')).toBe(TURNSTILE_SCRIPT_URL);
    const api = { render: vi.fn(), reset: vi.fn(), remove: vi.fn() };
    (window as { turnstile?: unknown }).turnstile = api;
    scripts[0]?.dispatchEvent(new Event('load'));
    await expect(pending).resolves.toBe(api);
    await expect(again).resolves.toBe(api);
  });
});
