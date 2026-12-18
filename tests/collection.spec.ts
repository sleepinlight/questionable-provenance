import { expect, test } from '@playwright/test';

// The contact sheet: 40 generated pieces hung on the collection wall at
// fixed seeds, so the artwork can be reviewed as a set (issue #12).
const CREWS = [
  ['Muscle', 'Forger', 'Hacker'],
  ['Safecracker', 'Acrobat', 'Grifter'],
  ['Muscle', 'Safecracker'],
];

test('collection wall shows 40 generated pieces with provenance', async ({ page }) => {
  await page.setViewportSize({ width: 1720, height: 1500 });
  const pieces = Array.from({ length: 40 }, (_, i) => ({
    seed: String(i + 1),
    museum: ['Halloran Gallery', 'Vellmouth Institute', 'Pell Island Museum'][i % 3],
    crew: CREWS[i % 3],
    turns: 9 + ((i * 7) % 15),
    alarm: i % 4 === 1,
    arrested: i % 9 === 4 ? 1 : 0,
  }));
  await page.addInitScript((data) => {
    localStorage.setItem('questionable-provenance.collection.v1', data);
  }, JSON.stringify(pieces));
  await page.goto('/?collection');
  await expect(page.locator('.wall-piece')).toHaveCount(40);
  await expect(page.getByText('Provenance: Halloran Gallery. Acquired in 9 turns by Muscle, Forger and Hacker. No witnesses.').first()).toBeVisible();
  // Grow the window to the whole wall so all 40 pieces are in one image.
  const height = await page.locator('.wall').evaluate((wall) => wall.scrollHeight);
  await page.setViewportSize({ width: 1720, height });
  await page.screenshot({ path: 'screenshots/contact-sheet.png' });
});

test('empty collection wall', async ({ page }) => {
  await page.goto('/?collection');
  await expect(page.getByRole('heading', { name: 'The collection' })).toBeVisible();
  await expect(page.locator('.wall-piece')).toHaveCount(0);
  await page.screenshot({ path: 'screenshots/collection-empty.png' });
});
