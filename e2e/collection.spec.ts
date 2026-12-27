import { expect, test } from '@playwright/test';

test('collection shell renders the first game', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Games' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tic-Tac-Toe' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cell 1: empty' })).toBeVisible();
});
