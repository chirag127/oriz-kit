# oriz-auth Worker template

A small Cloudflare Worker that sends Firebase email sign-in links through Resend.
It serves `POST /auth/email-link` and `GET /health`.

## Setup

1. Copy this folder into its own repo or app.
2. Install: `npm install @chirag127/oriz-auth wrangler`.
3. Edit `wrangler.jsonc`:
   - `ALLOWED_ORIGINS`: the exact origins of your sites, comma-separated.
   - `EMAIL_FROM`: a sender on a domain verified in Resend.
   - `APP_NAME`: the name shown in the email.
   - `namespace_id` values: they must be unique in your Cloudflare account.
4. Set the secrets:

   ```sh
   wrangler secret put TURNSTILE_SECRET
   wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON
   wrangler secret put RESEND_API_KEY
   ```

5. Deploy: `wrangler deploy`. The Worker runs on `oriz-auth.<account>.workers.dev`.

## Secrets

| Name | What it is |
| --- | --- |
| `TURNSTILE_SECRET` | Turnstile secret key for the widget's site key. |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | The whole service account key JSON. It needs permission to call Identity Toolkit (for example the Firebase Authentication Admin role). |
| `RESEND_API_KEY` | Resend API key with send access. |

## Firebase settings

- Turn on the Email link sign-in method in Firebase Authentication.
- Add every site domain to Authentication > Settings > Authorized domains.
  Otherwise `sendOobCode` rejects the `continueUrl`.

## Local development

Copy `.dev.vars.example` to `.dev.vars`, fill it in, then run `wrangler dev`.
Turnstile's test secret `1x0000000000000000000000000000000AA` always passes.

## Limits

- Resend Free sends 100 emails a day. This is the real cap.
- Firebase Spark allows 20,000 email link generations a day.
- The rate limits are 5 requests a minute per IP and 2 a minute per email (hashed).
  They are approximate and counted per Cloudflare location.
