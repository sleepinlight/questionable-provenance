import { expect, test, type Page } from '@playwright/test';

// Issue #3's proof: load the hand-made museum, play the checked-in winning
// replay (src/sim/heist.test.ts) through the real interface with mouse clicks
// and keys, save a screenshot per turn, and check the heist ends on "won".
const MUSEUM_1_WIN =
  'qp1~museum-1~MSF~Smove.pEEES_Smove.pSS_end_Spick.a7-5_end_Smove.pSSSS_Smove.pWWS_end_Smove.pSSEE_Smove.pSSS_end_Scrack.a8-14_end_Stake_Smove.pNNWW_end_Smove.pNNNN_Smove.pEENN_end_Smove.pNNNN_Smove.pWWN';

const CARD: Record<string, string> = { M: 'muscle', S: 'safecracker' };
const DELTA: Record<string, [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
/** Where the crew starts: the van tiles in reading order, crew order M, S. */
const START: Record<string, { x: number; y: number }> = { M: { x: 3, y: 1 }, S: { x: 4, y: 1 } };

async function settled(page: Page): Promise<void> {
  await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
}

async function clickTile(page: Page, tile: { x: number; y: number }): Promise<void> {
  const c = await page.evaluate((t) => window.flatView!.tileCenter(t), tile);
  // Move over the tile first so the interface sees a hover, as a player would.
  await page.mouse.move(c.x, c.y);
  await page.mouse.click(c.x, c.y);
}

test('the winning replay of museum 1 plays through the flat view and ends on won', async ({ page }) => {
  await page.goto('/?seed=museum-1&crew=MSF&view=2d');
  await expect(page.locator('.heist[data-turn="1"]')).toHaveCount(1);
  const pos = { M: { ...START.M! }, S: { ...START.S! } } as Record<string, { x: number; y: number }>;
  const shot = async () => {
    const turn = await page.locator('.heist').getAttribute('data-turn');
    await page.screenshot({ path: `screenshots/heist-turn-${String(turn).padStart(2, '0')}.png` });
  };
  // Turn 1 with the selected thief's moves and the next-turn forecast on.
  await page.keyboard.press('2');
  await page.keyboard.press('n');
  await shot();
  await page.keyboard.press('n');

  const actions = MUSEUM_1_WIN.split('~')[3]!.split('_');
  for (const text of actions) {
    if (text === 'end') {
      await page.getByRole('button', { name: /End turn/i }).click();
      await settled(page);
      await page.keyboard.press('2');
      await shot();
      continue;
    }
    const [head, ...fields] = text.split('.');
    const letter = head![0]!;
    const kind = head!.slice(1);
    await page.locator(`[data-thief="${CARD[letter]}"]`).click();
    const at = fields.find((f) => f.startsWith('a'));
    const path = fields.find((f) => f.startsWith('p'));
    let tile: { x: number; y: number };
    if (kind === 'move') {
      tile = { ...pos[letter]! };
      for (const d of path!.slice(1)) {
        tile.x += DELTA[d]![0];
        tile.y += DELTA[d]![1];
      }
      pos[letter] = tile;
    } else if (at) {
      const [x, y] = at.slice(1).split('-').map(Number);
      tile = { x: x!, y: y! };
    } else {
      // take: the piece lies in the case the Safecracker just opened.
      tile = { x: 8, y: 14 };
    }
    await clickTile(page, tile);
    await settled(page);
  }

  await expect(page.locator('.heist')).toHaveAttribute('data-status', 'won');
  await expect(page.locator('.heist-banner.won')).toBeVisible();
  // Same turn as the hand-written replay. The interface picks its own safest
  // path to each clicked tile, so a path string may differ; the tiles do not.
  await expect(page.locator('.heist')).toHaveAttribute('data-turn', '8');
  const played = await page.evaluate(() => window.heist!.replay());
  expect(played.split('_')).toHaveLength(MUSEUM_1_WIN.split('_').length);
  await page.screenshot({ path: 'screenshots/heist-won.png' });
});

test('a replay in the URL loads and shows the finished heist', async ({ page }) => {
  await page.goto(`/?replay=${MUSEUM_1_WIN}&view=2d`);
  await expect(page.locator('.heist')).toHaveAttribute('data-status', 'won');
  await expect(page.locator('.heist')).toHaveAttribute('data-turn', '8');
});

test('thieves sharing a van tile stand apart, and clicks there take turns selecting them', async ({ page }) => {
  // The Safecracker steps west onto the Muscle's van tile (SPEC.md 3.1: thieves share the van).
  await page.goto('/?replay=qp1~museum-1~MSF~Smove.pW&view=2d');
  await settled(page);
  await page.keyboard.press('1');
  await clickTile(page, START.M!);
  await expect(page.locator('.crew-button[data-thief="safecracker"]')).toHaveAttribute('aria-pressed', 'true');
  await clickTile(page, START.M!);
  await expect(page.locator('.crew-button[data-thief="muscle"]')).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: 'screenshots/heist-shared-van.png' });
});

test('a click on a van tile a teammate holds moves the selected thief there', async ({ page }) => {
  // The Safecracker steps one tile east off the van, then is sent back onto the Muscle's tile.
  await page.goto('/?replay=qp1~museum-1~MSF~Smove.pE&view=2d');
  await settled(page);
  await page.keyboard.press('2');
  await clickTile(page, START.M!);
  await settled(page);
  expect(await page.evaluate(() => window.heist!.replay())).toBe('qp1~museum-1~MSF~Smove.pE_Smove.pWW');
  await expect(page.locator('.crew-button[data-thief="safecracker"]')).toHaveAttribute('aria-pressed', 'true');
});

test('the two-move hint does not give away an unseen guard on the way (#141)', async ({ page }) => {
  // The Forger stands at 17,4. A guard the crew cannot see stands at 17,8, on the
  // outline's first move toward 18,11, so the real move is refused, but the hint
  // must read as it would with nobody there.
  const replay =
    'qp1~museum-1~MSF~Mmove.pNWW_Smove.pWWW_Smove.pE_Mmove.pESS_Fmove.pEEE_Fmove.pEESS_end_Mmove.pNN_Mmove.pSS_Fmove.pNE_Fmove.pE_Smove.pNEEE_Smove.pSSWW_end_Fmove.pESS_Mmove.pW_Fmove.pEEEE_Mmove.pNE_Smove.pEE_Smove.pEES_end';
  await page.goto(`/?replay=${replay}&view=2d`);
  await settled(page);
  await page.keyboard.press('3');
  const c = await page.evaluate((t) => window.flatView!.tileCenter(t), { x: 18, y: 11 });
  await page.mouse.move(c.x, c.y);
  await expect(page.locator('.heist-click')).toContainText('2 moves away');
});

test('a left click never runs a loud action: the Muscle smashes a case only by right-clicking', async ({ page }) => {
  // Turn 7: the Muscle stands at 7,14, next to the closed case at 8,14, with 2 AP. Smashing is his only action on it.
  const before =
    'qp1~museum-1~MSF~Mmove.pEEE_Mmove.pESS_Smove.pEEES_end_Mmove.pS_Mforce.a7-5_Smove.pSSSS_Smove.pSSSW_end_Mmove.pSSS_Smove.pWS_end_Mmove.pSSW_Smove.pSEES_Smove.pSS_end_Mmove.pWSS_Smove.pSW_end_Mmove.pESE_Mmove.pSS_end';
  await page.goto(`/?replay=${before}&view=2d`);
  await settled(page);
  await page.keyboard.press('1');
  const c = await page.evaluate(() => window.flatView!.tileCenter({ x: 8, y: 14 }));
  await page.mouse.move(c.x, c.y);
  await expect(page.locator('.heist-click')).toHaveText('Display case, with the piece. Click: nothing. Right-click: smash, loud.');
  await page.screenshot({ path: 'screenshots/heist-loud-right-click.png' });
  await page.mouse.click(c.x, c.y);
  await settled(page);
  expect(await page.evaluate(() => window.heist!.replay())).toBe(before);
  await page.mouse.click(c.x, c.y, { button: 'right' });
  await settled(page);
  expect(await page.evaluate(() => window.heist!.replay())).toBe(`${before}_Msmash.a8-14`);
});

test('pointing at a known fixture out of reach names it and says why nothing happens', async ({ page }) => {
  // Turn 1: the Safecracker is in the van, far from the lobby's north-east door.
  await page.goto('/?seed=museum-1&crew=MSF&view=2d');
  await settled(page);
  await page.keyboard.press('2');
  const c = await page.evaluate(() => window.flatView!.tileCenter({ x: 17, y: 5 }));
  await page.mouse.move(c.x, c.y);
  await expect(page.locator('.heist-click')).toHaveText("Door. Out of Safecracker's reach this move (4 tiles).");
});

test('a subdued guard is dragged by right-clicking where the Muscle should end', async ({ page }) => {
  // Turn 6 of a fun-report route: the Muscle stands at 7,12 with guard g2 subdued at 7,13.
  const before =
    'qp1~museum-1~MSF~Mmove.pEEE_Mmove.pESS_Smove.pEEES_end_Mmove.pS_Mforce.a7-5_Smove.pSSSS_Smove.pSSSW_end_Mmove.pSSS_Smove.pWS_end_Mmove.pSSW_Smove.pSEES_Smove.pSS_end_Mmove.pWSS_Ssmash.a8-14_Smove.pSEEN_end_Mmove.pEES_Msubdue.a7-13_Smove.pSWWN_Stake_end';
  await page.goto(`/?replay=${before}&view=2d`);
  await settled(page);
  await page.keyboard.press('1');
  const c = await page.evaluate(() => window.flatView!.tileCenter({ x: 7, y: 11 }));
  await page.mouse.move(c.x, c.y);
  await expect(page.locator('.heist-click')).toContainText('Right-click: drag there');
  await page.mouse.click(c.x, c.y, { button: 'right' });
  await settled(page);
  expect(await page.evaluate(() => window.heist!.replay())).toBe(`${before}_Mdrag.a7-13.pN`);
});

test('a link to a crew smaller than three explains why and leads back to the crew picker', async ({ page }) => {
  // Replays shared before #89 name two-thief crews; the rules now refuse them.
  await page.goto('/?replay=qp1~museum-1~MS~Smove.pE&view=2d');
  await expect(page.locator('.heist-error')).toContainText('This heist cannot start: the crew needs 3, the crew is 2.');
  await page.screenshot({ path: 'screenshots/heist-short-crew.png' });
  await page.locator('.heist-error-link').click();
  await expect(page).toHaveURL(/\?seed=museum-1&view=2d$/);
  await expect(page.locator('[data-thief="muscle"]')).toHaveCount(1);
});
