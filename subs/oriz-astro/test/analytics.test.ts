import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import reactRenderer from '@astrojs/react/server.js';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Analytics from '../src/Analytics.astro';
import BaseLayout from '../src/BaseLayout.astro';
import PageFrame from '../src/PageFrame.astro';

const TOKEN = '0123456789abcdef0123';

// Every old tracker variable is set on purpose: none of them may render anything now.
function stubAll(): void {
  vi.stubEnv('PUBLIC_CF_BEACON', TOKEN);
  vi.stubEnv('PUBLIC_GA_ID', 'G-TEST123456');
  vi.stubEnv('PUBLIC_POSTHOG_KEY', 'phc_test123');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('oriz-shell analytics: Cloudflare beacon only, no banner (FR-85)', () => {
  it('Analytics renders the beacon with the token and nothing from Google or PostHog', async () => {
    stubAll();
    const container = await AstroContainer.create();
    const html = await container.renderToString(Analytics);
    expect(html).toContain('https://static.cloudflareinsights.com/beacon.min.js');
    expect(html).toContain(TOKEN);
    expect(html).not.toMatch(/googletagmanager|gtag|google-analytics|data-oriz-ga4/);
    expect(html).not.toMatch(/posthog|data-oriz-consent/i);
  });

  it('Analytics renders nothing without a beacon token', async () => {
    vi.stubEnv('PUBLIC_CF_BEACON', '');
    const container = await AstroContainer.create();
    const html = await container.renderToString(Analytics);
    expect(html).not.toContain('cloudflareinsights');
  });

  describe.each([['BaseLayout', BaseLayout], ['PageFrame', PageFrame]] as const)('%s beacon opt-in', (_name, component) => {
    it.each([undefined, false, true])('requires explicit analytics=true, received %s', async (analytics) => {
      stubAll();
      const container = await AstroContainer.create();
      container.addServerRenderer({ name: '@astrojs/react', renderer: reactRenderer });
      container.addClientRenderer({ name: '@astrojs/react', entrypoint: '@astrojs/react/client.js' });
      const html = await container.renderToString(component, {
        props: {
          title: 'T', description: 'D', siteName: 'S', siteUrl: 'https://example.invalid', analytics,
          header: { name: 'S', homeHref: '/', search: false }, footer: { name: 'S', blurb: 'B' },
        },
        slots: { default: '<p>Page content</p>' },
      });
      expect(html.includes('static.cloudflareinsights.com/beacon.min.js')).toBe(analytics === true);
      expect(html.includes(TOKEN)).toBe(analytics === true);
      expect(html).toContain('Page content');
      expect(html).toContain('Skip to main content');
      expect(html).not.toMatch(/data-oriz-consent|Privacy choices|cookie banner/i);
      expect(html).not.toMatch(/googletagmanager|gtag\(/);
    });
  });

  it('ConsentBanner is gone from the source and the package exports', () => {
    const root = join(import.meta.dirname, '..');
    expect(existsSync(join(root, 'src/ConsentBanner.astro'))).toBe(false);
    const pkg = readFileSync(join(root, 'package.json'), 'utf8');
    expect(pkg).not.toContain('ConsentBanner');
    expect(pkg).toContain('./*.astro');
  });
});
