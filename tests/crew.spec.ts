import { expect, test, type Page } from '@playwright/test';

// Issue #25's proof: the six portraits and info cards on the crew sheet, the
// crew bar at actual size, and the live card on the heist screen, where the
// simulation decides which actions are blocked.
const SIX = ['muscle', 'safecracker', 'forger', 'hacker', 'acrobat', 'grifter'];

test('crew sheet: six portraits, the crew bar and six info cards', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 800 });
  await page.goto('/?crew-sheet');
  await expect(page.locator('[data-portrait]')).toHaveCount(6);
  await page.locator('.crew-lineup').screenshot({ path: 'screenshots/crew-portraits.png' });
  await page.locator('.crew-sheet-bar').screenshot({ path: 'screenshots/crew-bar.png' });
  for (const kind of SIX) {
    const card = page.locator(`[data-card="${kind}"]`);
    // No heist behind the card, so nothing is blocked.
    await expect(card.locator('.card-tile.off')).toHaveCount(0);
    await card.screenshot({ path: `screenshots/card-${kind}.png` });
  }
  await expect(page.locator('[data-card="hacker"] .card-name')).toHaveText('June Okafor');
});

async function openTile(page: Page, act: string): Promise<void> {
  await page.locator(`.info-card [data-act="${act}"]`).click();
}

test('heist screen: the card follows the simulation', async ({ page }) => {
  await page.goto('/?seed=museum-1&crew=MSF&view=2d');
  await page.locator('[data-thief="safecracker"]').click();
  const card = page.locator('.heist .info-card');
  await expect(card.locator('.card-name')).toHaveText('Augustin Pell');
  // At the van, no locked door is in reach: picking is blocked, and says why.
  await openTile(page, 'pick');
  await expect(card.locator('[data-act="pick"]')).toHaveClass(/off/);
  await expect(card.locator('.card-why')).toHaveText('Not now: stand next to a locked door.');
  // The cost comes from the simulation's tuning: picking takes the whole turn.
  await expect(card.locator('.card-c')).toHaveText('2 AP');
  await page.screenshot({ path: 'screenshots/heist-card-blocked.png' });
  await card.screenshot({ path: 'screenshots/heist-card-safecracker.png' });

  // Walk to the store's locked door and start the next turn: now it can be picked.
  await page.goto(`/?replay=qp1~museum-1~MSF~Smove.pSWWW_Smove.pWWSS_end&view=2d`);
  await page.locator('[data-thief="safecracker"]').click();
  await openTile(page, 'pick');
  await expect(card.locator('[data-act="pick"]')).not.toHaveClass(/off/);
  await expect(card.locator('.card-why')).toHaveCount(0);
  await expect(card.locator('.card-stats')).toContainText('2 of 2 left');

  await page.locator('[data-thief="muscle"]').click();
  await expect(card.locator('.card-name')).toHaveText('Hollis Brack');
  await openTile(page, 'force');
  await expect(card.locator('.card-c')).toHaveText('1 AP, loud (noise 6)');
  await card.screenshot({ path: 'screenshots/heist-card-muscle.png' });
});
