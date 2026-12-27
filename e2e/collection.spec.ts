import { expect, test } from '@playwright/test';

test('collection shell renders the first game', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Games' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tic-Tac-Toe' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cell 1: empty' })).toBeVisible();
});

test('layout stays usable across narrow, tablet, and desktop viewports', async ({ page }) => {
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
    await expect(page.getByRole('heading', { name: 'Tic-Tac-Toe' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cell 1: empty' })).toBeVisible();
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
  }
});


test('mobile room view prioritizes the playable game over secondary panels', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Tic-Tac-Toe' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cell 1: empty' })).toBeVisible();
  await expect(page.locator('.info-card')).toBeHidden();
  await expect(page.locator('.footer')).toBeHidden();
  const board = await page.locator('.board').boundingBox();
  expect(board).not.toBeNull();
  expect(board!.width).toBeGreaterThan(250);
  expect(board!.width).toBeLessThanOrEqual(360);
});
