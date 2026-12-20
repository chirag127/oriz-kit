import { expect, test } from '@playwright/test';

test('home page renders the shell, no consent banner and no console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    // The demo beacon token is fake, so its report request fails; the message text has no URL, the location has.
    if (message.type() === 'error' && !message.location().url.includes('cloudflareinsights'))
      errors.push(message.text());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'oriz-kit demo' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Demo' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Your privacy choices' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reject' })).toHaveCount(0);
  expect(errors.filter((text) => !text.includes('cloudflareinsights'))).toEqual([]);
});

test('header is not sticky', async ({ page }) => {
  await page.goto('/');
  const position = await page
    .locator('header')
    .first()
    .evaluate((el) => getComputedStyle(el).position);
  expect(['static', 'relative']).toContain(position);
});

test('oriz-shell React parts: plain nav buttons, same heights, nothing sticky', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/shell/');
  const nav = page.getByRole('navigation', { name: 'Sections', exact: true });
  const item = nav.getByRole('link', { name: 'Guide' });
  const style = await item.evaluate((el) => {
    const s = getComputedStyle(el);
    return { border: s.borderTopWidth, radius: s.borderTopLeftRadius, height: el.getBoundingClientRect().height };
  });
  expect(style).toEqual({ border: '0px', radius: '8px', height: 36 });
  const search = await page.locator('[data-oriz-palette-open]').evaluate((el) => el.getBoundingClientRect().height);
  const theme = await page
    .getByLabel('Theme', { exact: true })
    .first()
    .evaluate((el) => el.getBoundingClientRect().height);
  expect([search, theme]).toEqual([36, 36]);
  for (const sel of ['header', 'nav[aria-label="Sidebar"]', 'nav[aria-label="On this page"]']) {
    expect(
      await page
        .locator(sel)
        .first()
        .evaluate((el) => getComputedStyle(el).position),
    ).not.toBe('sticky');
  }
  await expect(page.locator('footer')).toContainText('AGPL-3.0-or-later');
});
