import { expect, test } from '@playwright/test';

const gameUrl = 'http://127.0.0.1:4174';

test('standalone Tic-Tac-Toe app mounts and accepts a local move', async ({ page }) => {
  await page.goto(gameUrl);
  await expect(page.getByRole('heading', { level: 1, name: 'Tic-Tac-Toe' })).toBeVisible();
  const viewportHeight = await page.evaluate(() => window.innerHeight);
  await expect(page.locator('main')).toHaveCSS('min-height', `${viewportHeight}px`);
  await expect(page.getByRole('status')).toContainText('Standalone preview');
  const firstCell = page.getByRole('button', { name: 'Cell 1: empty' });
  await expect(firstCell).toBeVisible();
  await firstCell.click();
  await expect(page.getByRole('button', { name: 'Cell 1: X' })).toBeVisible();
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByRole('button', { name: 'Cell 1: empty' })).toBeVisible();
});

test('standalone game stays within a narrow mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(gameUrl);
  await expect(page.getByRole('heading', { level: 1, name: 'Tic-Tac-Toe' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Tic-Tac-Toe board' })).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
});
