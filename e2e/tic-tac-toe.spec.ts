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

test('keeps the board capped at 320px on narrow landscape screens', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 650 });
  await page.goto(gameUrl);
  await expect(page.getByRole('group', { name: 'Tic-Tac-Toe board' })).toBeVisible();

  const boardWidth = await page.locator('.board').evaluate((board) =>
    board.getBoundingClientRect().width,
  );
  expect(boardWidth).toBeLessThanOrEqual(320);
});

test('desktop Free4Talk embed keeps the full board visible in a 500px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  await page.goto(gameUrl);

  const header = page.locator('.topbar');
  const board = page.getByRole('group', { name: 'Tic-Tac-Toe board' });
  await expect(header).toBeVisible();
  await expect(board).toBeVisible();

  const layout = await page.evaluate(() => {
    const headerRect = document.querySelector('.topbar')!.getBoundingClientRect();
    const boardRect = document.querySelector('.board')!.getBoundingClientRect();
    return {
      headerHeight: headerRect.height,
      boardBottom: boardRect.bottom,
      viewportHeight: window.innerHeight,
      boardSize: boardRect.width,
    };
  });

  expect(layout.headerHeight).toBeLessThanOrEqual(40);
  expect(layout.boardSize).toBeGreaterThanOrEqual(280);
  expect(layout.boardBottom).toBeLessThanOrEqual(layout.viewportHeight);
});
