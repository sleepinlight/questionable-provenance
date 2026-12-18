import { expect, test } from '@playwright/test';

// Issue #66: pick a crew from the six, then land in the heist with it.

test('the title link opens the picker; a picked crew starts the heist', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Case the Halloran Annexe' }).click();
  await expect(page.locator('.pick-card')).toHaveCount(6);
  // Thieves the simulation has not registered cannot be picked.
  const hacker = page.locator('[data-thief="hacker"]');
  await expect(hacker).toHaveAttribute('aria-disabled', 'true');
  await hacker.click({ force: true });
  await expect(hacker).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.pick-go')).toBeDisabled();

  await page.locator('[data-thief="safecracker"]').click();
  await page.locator('[data-thief="forger"]').click();
  await page.locator('[data-thief="forger"]').hover();
  await expect(page.locator('.pick-count')).toHaveText('2 of 3');
  await page.screenshot({ path: 'screenshots/picker.png' });

  await page.locator('[data-thief="hacker"]').hover();
  await page.screenshot({ path: 'screenshots/picker-locked.png' });

  await page.locator('.pick-go').click();
  await expect(page).toHaveURL(/seed=museum-1&crew=SF/);
});

test('one to three: the van caps the crew, and one thief is enough', async ({ page }) => {
  await page.goto('/?seed=museum-1&view=2d');
  for (const k of ['muscle', 'safecracker', 'forger']) await page.locator(`[data-thief="${k}"]`).click();
  await expect(page.locator('.pick-count')).toHaveText('3 of 3');
  await page.locator('[data-thief="muscle"]').click();
  await page.locator('[data-thief="safecracker"]').click();
  await expect(page.locator('.pick-count')).toHaveText('1 of 3');
  await page.locator('.pick-go').click();
  // ?view=2d carries through, and the heist seats just the Forger.
  await expect(page).toHaveURL(/seed=museum-1&crew=F&view=2d/);
  await expect(page.locator('.crew-button')).toHaveCount(1);
});
