import { expect, test } from '@playwright/test';

test('home page renders the shell, consent banner and no console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'oriz-kit demo' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Demo' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Your privacy choices' })).toBeVisible();
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByRole('region', { name: 'Your privacy choices' })).toBeHidden();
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
