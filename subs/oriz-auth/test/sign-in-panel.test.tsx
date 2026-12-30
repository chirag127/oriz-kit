// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  preloadAuth: vi.fn(async () => {}),
  signInWithGoogle: vi.fn(async () => null),
  requestEmailLink: vi.fn(async () => {}),
}));
const captcha = vi.hoisted(() => ({
  load: vi.fn(),
  render: vi.fn((_container: HTMLElement, _options: { callback: (token: string) => void }) => 'widget'),
  remove: vi.fn(), reset: vi.fn(),
}));
vi.mock('../src/index.js', () => auth);
vi.mock('../src/react/turnstile.js', () => ({ loadTurnstile: captcha.load }));
import { SignInPanel, type SignInPanelProps } from '../src/react/sign-in-panel.js';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.clearAllMocks();
  captcha.load.mockResolvedValue({ render: captcha.render, remove: captcha.remove, reset: captcha.reset });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function render(props: SignInPanelProps = {}) {
  await act(async () => root.render(<SignInPanel {...props} />));
}
async function openEmail() {
  await act(async () => {
    const details = container.querySelector('details')!;
    details.open = true;
    details.dispatchEvent(new Event('toggle'));
  });
}

describe('optional email sign-in', () => {
  it.each([
    {},
    { turnstileSiteKey: 'site-key' },
    { emailLinkEndpoint: 'https://worker.example/auth/email-link' },
    { turnstileSiteKey: ' ', emailLinkEndpoint: 'https://worker.example/auth/email-link' },
    { turnstileSiteKey: 'site-key', emailLinkEndpoint: ' ' },
  ])('keeps Google available without complete email configuration: %j', async (props) => {
    await render(props);
    expect(container.querySelector('details')).toBeNull();
    expect(container.querySelector('form')).toBeNull();
    expect(captcha.load).not.toHaveBeenCalled();
    expect(auth.requestEmailLink).not.toHaveBeenCalled();
    await act(async () => container.querySelector('button')!.click());
    expect(auth.signInWithGoogle).toHaveBeenCalledTimes(1);
  });

  it('loads Turnstile only when configured email options are opened and sends after completion', async () => {
    await render({ turnstileSiteKey: 'site-key', emailLinkEndpoint: 'https://worker.example/auth/email-link' });
    expect(captcha.load).not.toHaveBeenCalled();
    expect(container.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
    await openEmail();
    expect(captcha.load).toHaveBeenCalledTimes(1);
    const options = captcha.render.mock.calls[0]!;
    await act(async () => {
      const input = container.querySelector('input')!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'person@example.com');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      options[1].callback('verified-token');
    });
    await act(async () => container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(auth.requestEmailLink).toHaveBeenCalledWith({ email: 'person@example.com', turnstileToken: 'verified-token', endpoint: 'https://worker.example/auth/email-link' });
    expect(container.querySelector('[role="status"]')?.textContent).toContain('person@example.com');
    expect(captcha.remove).toHaveBeenCalledWith('widget');
  });

  it('removes an active widget when email configuration is disabled', async () => {
    await render({ turnstileSiteKey: 'site-key', emailLinkEndpoint: 'https://worker.example/auth/email-link' });
    await openEmail();
    await render();
    expect(captcha.remove).toHaveBeenCalledWith('widget');
    expect(container.querySelector('form')).toBeNull();
    expect(auth.requestEmailLink).not.toHaveBeenCalled();
  });
});
