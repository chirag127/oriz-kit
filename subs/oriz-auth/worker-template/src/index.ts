// Email sign-in link Worker: POST /auth/email-link, GET /health.
import { createEmailLinkHandler, type EmailLinkEnv } from '@chirag127/oriz-auth/worker';

export default {
  async fetch(request: Request, env: EmailLinkEnv): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/auth/email-link') return createEmailLinkHandler(env)(request);
    if (pathname === '/health') return new Response('ok', { headers: { 'cache-control': 'no-store' } });
    return new Response('Not found', { status: 404 });
  },
};
