import { expect, test } from '@playwright/test';

test('catalogue lists games and links to independent deployments', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Games' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tic-Tac-Toe' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('independent deployment URL is not configured');
  await expect(page.getByRole('button', { name: /Cell 1/ })).toHaveCount(0);
  await expect(page.locator('.board')).toHaveCount(0);
});

test('catalogue layout stays usable across narrow, tablet, and desktop viewports', async ({ page }) => {
  const viewports = [
    { width: 320, height: 740 },
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
  ];

  await page.goto('/');
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await expect(page.getByRole('heading', { name: 'Games' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tic-Tac-Toe' })).toBeVisible();
    await expect(page.locator('.game-card')).toBeVisible();
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
  }
});

test('mobile catalogue keeps game discovery readable without embedding game runtime', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Tic-Tac-Toe' })).toBeVisible();
  await expect(page.locator('.game-card')).toBeVisible();
  await expect(page.locator('.board')).toHaveCount(0);
  await expect(page.locator('.footer')).toBeVisible();
});
