# @chirag127/oriz-auth

Firebase Auth (Spark plan) for static Next.js sites.

- Browser helpers load Firebase only when they are needed. Public pages ship no Firebase code.
- A React sign-in panel: Google first, and an email link under "Other options".
- A Cloudflare Worker handler that sends email sign-in links through Resend.
- `verifyFirebaseIdToken` for Workers that need to check a signed-in user.

## Install

```sh
pnpm add @chirag127/oriz-auth
```

React 19 is a peer dependency for `@chirag127/oriz-auth/react`. Firebase 13.5.0 is a dependency.
With Tailwind v4, add `@source "../node_modules/@chirag127/oriz-auth/dist";` to your CSS.

## Browser (`@chirag127/oriz-auth`)

```ts
import { initAuth, signInWithGoogle, onUserChanged, getIdToken, signOut } from '@chirag127/oriz-auth';

initAuth({ apiKey, authDomain, projectId, appId }); // stores the config, loads nothing
await signInWithGoogle(); // popup; redirect on mobile or when the popup is blocked
const stop = onUserChanged((user) => console.log(user?.uid));
const token = await getIdToken(); // send as `Authorization: Bearer <token>`
```

Email link flow:

```ts
await requestEmailLink({ email, turnstileToken, endpoint: 'https://oriz-auth.<account>.workers.dev/auth/email-link' });
// On the page the link opens:
await completeEmailLinkSignIn(); // returns null when the URL is not an email link
```

Errors are `AuthError` objects with a `code` and a message that is safe to show.
When Firebase or Resend is over quota, the message is
"Sign-in is busy, try later; the app still works on this device." and `error.isBusy` is true.

## React (`@chirag127/oriz-auth/react`)

```tsx
'use client';
import { AuthProvider, SignInPanel, useUser } from '@chirag127/oriz-auth/react';

<AuthProvider firebaseConfig={config}>
  <SignInPanel turnstileSiteKey="..." emailLinkEndpoint="https://.../auth/email-link" />
</AuthProvider>;

const { user, status } = useUser(); // status: 'loading' | 'signed-in' | 'signed-out'
```

For the `/account/` page, `<AccountPanel {...sameProps} />` shows the sign-in panel when signed out and the
user's name, email, sign-in method and a "Sign out" button when signed in. It must sit inside `AuthProvider`.

Config from env (Next.js inlines only literal reads, so pass them in):

```ts
import { firebaseConfigFromEnv } from '@chirag127/oriz-auth';

const config = firebaseConfigFromEnv({
  PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
}); // null when unset, throws when only partly set
```

`AuthProvider` loads Firebase only if the user signed in before on this device, opened an email link,
is coming back from a Google redirect, or opened the panel. Pass `eager` to load it at once.
The panel loads the Turnstile script only when "Other options" is opened.

## Worker (`@chirag127/oriz-auth/worker`)

Framework-free, uses only `fetch` and WebCrypto.

```ts
import { createEmailLinkHandler, verifyFirebaseIdToken } from '@chirag127/oriz-auth/worker';

const handler = createEmailLinkHandler(env); // POST /auth/email-link
const { uid, email } = await verifyFirebaseIdToken(idToken, projectId);
```

The handler checks the origin against `ALLOWED_ORIGINS`, validates the JSON body, verifies Turnstile,
applies rate limits per IP and per email, gets a Google access token from the service account
(an RS256 JWT, cached for about 55 minutes), calls `accounts:sendOobCode` with `returnOobLink: true`,
and sends the link with Resend. It always answers `202 { ok: true }` on success, so it does not reveal
whether an account exists. It never logs the email, the link or any key.

Error codes: `bad-origin` (403), `invalid-email`, `invalid-continue-url`, `bad-request` (400),
`captcha-failed` (403), `rate-limited` (429), `busy` (503), `send-failed` (502), `server-misconfigured` (500).

### Rate limiting

The Worker uses the Cloudflare Workers Rate Limiting binding (`ratelimits` in `wrangler.jsonc`,
generally available since 2025-09-19). It needs no extra service and adds no storage.
Counts are approximate and per Cloudflare location, which is fine for abuse protection.
Without a binding the handler falls back to an in-memory counter per isolate.
D1 was not used: it would spend writes on every request.

See `worker-template/` for a ready Worker and the list of secrets.

## Limits

- Firebase Spark: about 3,000 daily active users with Identity Platform, 20,000 email links a day.
- Resend Free: 100 emails a day, 3,000 a month.
- Firebase Auth adds about 38 KB gzip when it loads.
