// Friendly messages for Firebase Auth errors and for the email-link Worker's error codes.

export const BUSY_MESSAGE = 'Sign-in is busy, try later; the app still works on this device.';

const MESSAGES: Record<string, string> = {
  // Firebase Auth codes.
  'auth/popup-closed-by-user': 'Sign-in was cancelled.',
  'auth/cancelled-popup-request': 'Sign-in was cancelled.',
  'auth/user-cancelled': 'Sign-in was cancelled.',
  'auth/popup-blocked': 'The sign-in window was blocked. Allow pop-ups for this site and try again.',
  'auth/network-request-failed': 'No connection. Check your network and try again.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/quota-exceeded': BUSY_MESSAGE,
  'auth/invalid-action-code': 'This sign-in link has expired or was already used. Ask for a new one.',
  'auth/expired-action-code': 'This sign-in link has expired or was already used. Ask for a new one.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/missing-email': 'Enter the email address you used to ask for the link.',
  'auth/user-disabled': 'This account is disabled.',
  'auth/account-exists-with-different-credential':
    'This email already uses another sign-in method. Try the email link under Other options.',
  'auth/unauthorized-domain': 'Sign-in is not set up for this site yet.',
  'auth/operation-not-allowed': 'Sign-in is not set up for this site yet.',
  'auth/web-storage-unsupported': 'Your browser blocks the storage that sign-in needs. Allow site data and try again.',
  'auth/not-initialized': 'Sign-in is not set up for this site yet.',
  'auth/internal-error': 'Something went wrong. Try again.',
  // Worker codes (see worker/email-link.ts).
  'invalid-email': 'Enter a valid email address.',
  'captcha-failed': 'The security check did not pass. Try again.',
  'captcha-unavailable': 'The security check is not available right now. Try again in a minute.',
  'rate-limited': 'Too many requests. Wait a minute and try again.',
  busy: BUSY_MESSAGE,
  'send-failed': 'We could not send the email. Try again later.',
  'bad-origin': 'Sign-in is not set up for this site yet.',
  'invalid-continue-url': 'Sign-in is not set up for this site yet.',
  'server-misconfigured': 'Sign-in is not set up for this site yet.',
  'bad-request': 'Something went wrong. Reload the page and try again.',
};

const DEFAULT_MESSAGE = 'Sign-in failed. Try again.';
const QUOTA_PATTERN = /QUOTA|RESOURCE_EXHAUSTED|quota-exceeded/i;

export function friendlyAuthMessage(code: string): string {
  if (MESSAGES[code]) return MESSAGES[code];
  if (/^http-(429|503)$/.test(code)) return BUSY_MESSAGE;
  return DEFAULT_MESSAGE;
}

/** An error with a stable `code` and a `message` that is safe to show to users. */
export class AuthError extends Error {
  readonly code: string;

  constructor(code: string, message: string = friendlyAuthMessage(code)) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }

  /** True when sign-in is over a quota; the app should keep working signed out. */
  get isBusy(): boolean {
    return this.message === BUSY_MESSAGE;
  }
}

/** Converts any thrown value (Firebase errors included) into an `AuthError` with a friendly message. */
export function toAuthError(error: unknown): AuthError {
  if (error instanceof AuthError) return error;
  const record: { code?: unknown; message?: unknown } = typeof error === 'object' && error !== null ? error : {};
  const code = typeof record.code === 'string' ? record.code : 'auth/internal-error';
  const detail = typeof record.message === 'string' ? record.message : '';
  if (QUOTA_PATTERN.test(code) || QUOTA_PATTERN.test(detail)) return new AuthError(code, BUSY_MESSAGE);
  return new AuthError(code);
}
