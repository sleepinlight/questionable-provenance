import { expect, test, type Page } from '@playwright/test';

// Issue #73: "Route the signal", the Hacker's log-in (SPEC.md 3.11). Her first
// terminal action each time she sits down opens it; the terminal is always
// wired, so the third fumble trips the alarm. Renewing the hold next turn
// opens nothing. Behind the master switch and its own (?minigame-wires).

/** Museum 2's no-Muscle win (src/sim/museums/wins.ts) up to the Hacker sitting down at the colonnade terminal, turn 7. */
const SEATED =
  'qp1~museum-2~SGH~Smove.pSSSW_Smove.pWW_Gmove.pSSSW_Gmove.pWW_end_Spick.a11-5_Gmove.pWSSS_Gmove.pSSSW_end_Gmove.pWSSE_Gmove.pEES_end_end_Smove.pSSSS_end_Gmove.pSSSW_Gmove.pSSEE_Hmove.pSSSW_Hmove.pWWWW_end_Gmove.pESSS_Gmove.pNW_Hmove.pSSEE';
const LASER = { x: 12, y: 14 };
const ON = '&minigames=on&minigame-wires=on';

let stillCalls = 0;

/** Where a tile is in the 3D view once the camera holds still (see tests/board3d.spec.ts). */
async function stillCenter(page: Page, tile: { x: number; y: number }): Promise<{ x: number; y: number }> {
  const call = ++stillCalls;
  const handle = await page.waitForFunction(
    ({ t, call }) => {
      const w = window as unknown as { still?: { call: number; at: string; frames: number } };
      const c = window.board3d!.tileCenter(t);
      const at = `${c.x},${c.y}`;
      const s = w.still;
      w.still = s && s.call === call && s.at === at ? { call, at, frames: s.frames + 1 } : { call, at, frames: 0 };
      return w.still.frames >= 2 && c;
    },
    { t: tile, call },
    { polling: 'raf' },
  );
  return (await handle.jsonValue()) as { x: number; y: number };
}

/** Select the Hacker and click the laser her terminal is wired to. */
async function cut(page: Page): Promise<void> {
  await page.keyboard.press('3');
  const c = await stillCenter(page, LASER);
  await page.mouse.move(c.x, c.y);
  await page.mouse.click(c.x, c.y);
}

async function open(page: Page, extra: string): Promise<void> {
  await page.goto(`/?replay=${SEATED}${extra}`);
  await expect(page.locator('.board3d canvas')).toBeVisible();
  await expect(page.locator('.heist[data-turn="7"][data-busy="false"]')).toHaveCount(1);
  await page.waitForFunction(() => !!window.board3d);
}

const replay = (page: Page) => page.evaluate(() => window.heist!.replay());

test('switched off on its own, the log-in is sent clean', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page, '&minigames=on&minigame-wires=off');
  await cut(page);
  await expect(page.locator('.minigame')).toHaveCount(0);
  await expect.poll(() => replay(page)).toBe(`${SEATED}_Hcut.a12-14`);
});

test('the log-in opens on her first cut, the solver wins it, and renewing the cut opens nothing', async ({ page }) => {
  test.setTimeout(90_000);
  await open(page, ON);
  await cut(page);
  const game = page.locator('.minigame');
  await expect(game).toBeVisible();
  await expect(game.locator('.minigame-head b')).toHaveText('Route the signal');
  await expect(game.locator('.minigame-wire')).toHaveText('Wired. Fumbles 0 of 2 forgiven.');
  await page.screenshot({ path: 'screenshots/wires-ready.png' });

  await page.keyboard.press('Space');
  // Keyboard play: the cursor moves with the arrows and Space turns the tile under it.
  const before = await game.locator('svg').innerHTML();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await expect.poll(() => game.locator('svg').innerHTML()).not.toBe(before);
  await page.screenshot({ path: 'screenshots/wires-level-2.png' });

  await page.evaluate(() => window.minigame!.solve());
  await expect(game.locator('.minigame-say')).toHaveText('Done.');
  await page.screenshot({ path: 'screenshots/wires-won.png' });
  await expect(game).toHaveCount(0);
  await expect.poll(() => replay(page)).toBe(`${SEATED}_Hcut.a12-14`);

  // Next turn she pays to keep the laser cut: still seated, so no log-in.
  await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
  await page.keyboard.press('e');
  await expect(page.locator('.heist[data-turn="8"][data-busy="false"]')).toHaveCount(1);
  await cut(page);
  await expect.poll(() => replay(page)).toBe(`${SEATED}_Hcut.a12-14_end_Hcut.a12-14`);
  await expect(game).toHaveCount(0);
});

test('three fumbles on the wired terminal trip the alarm, and the cut still happens', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, ON);
  await cut(page);
  const game = page.locator('.minigame');
  for (let fumble = 1; fumble <= 3; fumble++) {
    await page.keyboard.press('Space');
    await expect(game).toHaveAttribute('data-phase', 'fumble', { timeout: 30_000 });
    if (fumble === 1) await page.screenshot({ path: 'screenshots/wires-fumble.png' });
  }
  await expect(game).toHaveAttribute('data-tripped', 'true');
  await expect(game.locator('.minigame-wire')).toHaveText('Alarm tripped. Finish anyway: the guards hunt once you are done.');
  await page.screenshot({ path: 'screenshots/wires-tripped.png' });

  await page.evaluate(() => window.minigame!.solve());
  await expect(game).toHaveCount(0);
  await expect.poll(() => replay(page)).toBe(`${SEATED}_Hcut.a12-14.f3`);
  await expect(page.locator('.heist-log')).toContainText('fumbled');
});
