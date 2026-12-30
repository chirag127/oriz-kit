// Sentry DSN parsing. A DSN is public by design (https://docs.sentry.io/concepts/key-terms/dsn-explainer/):
// https://<public key>@<host>/<project id>. It goes in the page; the auth token never does.

export interface ParsedDsn {
  readonly publicKey: string;
  readonly host: string;
  readonly projectId: string;
  /** Envelope endpoint with the public key as the `sentry_key` query parameter (no custom headers). */
  readonly envelopeUrl: string;
}

/** Returns null for an empty or malformed DSN, so a missing value simply keeps reporting off. */
export function parseDsn(dsn: string | undefined | null): ParsedDsn | null {
  const raw = dsn?.trim();
  if (!raw) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const projectId = url.pathname.replace(/^\/+|\/+$/g, '');
  if (url.protocol !== 'https:' || !url.username || !/^\d+$/.test(projectId)) {
    return null;
  }
  const publicKey = decodeURIComponent(url.username);
  const host = url.host;
  return {
    publicKey,
    host,
    projectId,
    envelopeUrl: `https://${host}/api/${projectId}/envelope/?sentry_version=7&sentry_key=${encodeURIComponent(publicKey)}`,
  };
}
