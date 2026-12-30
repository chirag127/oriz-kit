# @chirag127/oriz-errors

Tiny browser error reporter for Sentry. Zero runtime dependencies and no Sentry SDK download.

- Sends uncaught errors and unhandled promise rejections to the Sentry envelope endpoint with `fetch`.
- Sends nothing until an error happens. The reporter itself is a few KB.
- Samples 10% of errors by default (`sampleRate`), at most 5 per page view (`maxEvents`), and skips duplicates.
- No user, cookies, headers, breadcrumbs, session replay or performance tracing.
- `sdk.settings.infer_ip: "never"` asks Sentry not to store the visitor IP address.
- Query strings and fragments are cut from every URL. Email addresses and long numbers in messages are masked.
- The request uses `credentials: "omit"` and a plain text body, so it needs no CORS preflight.

## Use it only after consent

```ts
import { startErrorReporting } from '@chirag127/oriz-errors';

const reporter = startErrorReporting({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  release: 'my-site@1.0.0',
  environment: 'production',
});

// When the visitor withdraws consent:
reporter.stop();
```

An empty or malformed DSN returns an inactive reporter, so the code can ship before the DSN exists.

A DSN is public by design. Never put a Sentry auth token in a page.

## Free plan

The Sentry Developer plan is free and needs no card. Keep the low sample rate so the monthly error quota lasts.
