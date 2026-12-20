import { expect, test, type Page } from '@playwright/test';

// Issue #71: the mini-game overlay and its setting, behind feature flags
// (src/ui/minigames/setting.ts): a master switch and one per game. With the
// master switch off, the title has no setting and a lock pick is sent clean
// with no overlay, exactly as before mini-games. ?minigames=on and
// ?minigame-<game>=off flip them in this browser.

/** The Safecracker beside museum 1's mechanical lock at 7,5, with 2 AP. */
const AT_THE_LOCK = 'qp1~museum-1~MSF~Smove.pSWWW_Smove.pWWSS_end';
const LOCK = { x: 7, y: 5 };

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

/** Open the heist at the lock in the 3D view, select the Safecracker and click the lock. */
async function pickTheLock(page: Page, extra = ''): Promise<void> {
  await page.goto(`/?replay=${AT_THE_LOCK}${extra}`);
  await expect(page.locator('.board3d canvas')).toBeVisible();
  await expect(page.locator('.heist[data-turn="2"][data-busy="false"]')).toHaveCount(1);
  await page.waitForFunction(() => !!window.board3d);
  await page.keyboard.press('2');
  const c = await stillCenter(page, LOCK);
  await page.mouse.move(c.x, c.y);
  await page.mouse.click(c.x, c.y);
}

test('with the flag off, the title has no setting and a pick is sent clean', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Questionable Provenance' })).toBeVisible();
  await expect(page.locator('.title-minigames')).toHaveCount(0);

  await pickTheLock(page);
  await expect(page.locator('.minigame')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.heist!.replay())).toBe(`${AT_THE_LOCK}_Spick.a7-5`);
});

test('?minigames=on shows the setting on the title and keeps the choice', async ({ page }) => {
  await page.goto('/?minigames=on');
  const row = page.locator('.title-minigames');
  await expect(row).toBeVisible();
  await expect(row.locator('.title-chip.on')).toHaveText('on');
  await row.getByRole('button', { name: 'relaxed' }).click();
  await expect(row.locator('em')).toHaveText('No timer, wider windows.');
  await page.screenshot({ path: 'screenshots/minigames-setting.png' });

  // The flag and the setting stay in this browser without the parameter.
  await page.goto('/');
  await expect(page.locator('.title-minigames .title-chip.on')).toHaveText('relaxed');
  await page.goto('/?minigames=off');
  await expect(page.locator('.title-minigames')).toHaveCount(0);
});

test('a game switched off on its own is sent clean with the master switch on', async ({ page }) => {
  test.setTimeout(60_000);
  await pickTheLock(page, '&minigames=on&minigame-pins=off');
  await expect(page.locator('.minigame')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.heist!.replay())).toBe(`${AT_THE_LOCK}_Spick.a7-5`);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('questionable-provenance.minigames-flags.v1')!));
  expect(saved).toEqual({ all: true, games: { pins: false } });
});

// "Set the pins" (src/ui/minigames/games/pins.ts): the solver plays through real key
// presses timed by the game's own solver.

/** Open a mini-game over the heist screen through the test hook, without waiting for it to end. */
async function openGame(page: Page, challenge: Record<string, unknown>): Promise<void> {
  await page.evaluate((c) => {
    const w = window as unknown as { result?: number };
    delete w.result;
    void window.heist!.minigame(c).then((n) => (w.result = n));
  }, challenge);
  await expect(page.locator('.minigame[data-phase="ready"]')).toBeVisible();
}

async function result(page: Page): Promise<number> {
  await expect(page.locator('.minigame')).toHaveCount(0, { timeout: 15_000 });
  return page.evaluate(() => (window as unknown as { result: number }).result);
}

test('a lock pick in the 3D view opens Set the pins, freezes the board, and the solver sends it clean', async ({ page }) => {
  test.setTimeout(60_000);
  await pickTheLock(page, '&minigames=on&minigame-pins=on');
  const game = page.locator('.minigame');
  await expect(game).toHaveAttribute('data-phase', 'ready');
  await expect(game.locator('.minigame-wire')).toHaveText('Not wired. A fumble costs only time.');
  await expect(page.locator('.heist')).toHaveAttribute('data-busy', 'true');
  // The board is frozen: End turn's key does nothing while the game is open.
  await page.keyboard.press('Enter');
  await expect(game).toHaveAttribute('data-phase', 'run');
  await expect(page.locator('.heist')).toHaveAttribute('data-turn', '2');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'screenshots/minigame-pins-3d.png' });
  await page.evaluate(() => window.minigame!.solve());
  await expect(game).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.heist!.replay())).toBe(`${AT_THE_LOCK}_Spick.a7-5`);
});

for (const level of [1, 2, 3]) {
  test(`the solver wins Set the pins at level ${level}`, async ({ page }) => {
    await page.goto(`/?replay=${AT_THE_LOCK}&view=2d`);
    await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
    await openGame(page, { level });
    // The panel keeps its place between phases, so a click aimed before Start lands where it was aimed.
    const before = await page.locator('.minigame-stage').boundingBox();
    await page.keyboard.press('Space');
    expect(await page.locator('.minigame-stage').boundingBox()).toEqual(before);
    // Level 3 has five pins; the lit one carries a pointer as well as its amber frame.
    await expect(page.locator('.minigame-stage text', { hasText: 'SET' })).toHaveCount(0);
    await expect(page.locator('.minigame-stage path')).toHaveCount(1);
    expect(await page.locator('.minigame-stage rect[height="160"]').count()).toBe(level === 3 ? 5 : 4);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `screenshots/minigame-pins-level-${level}-board.png` });
    await page.locator('.minigame-panel').screenshot({ path: `screenshots/minigame-pins-level-${level}.png` });
    await page.evaluate(() => window.minigame!.solve());
    expect(await result(page)).toBe(0);
  });
}

test('the same fixture always gives the same pins, and another fixture different ones', async ({ page }) => {
  await page.goto(`/?replay=${AT_THE_LOCK}&view=2d`);
  await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
  const puzzle = async (seed: string) => {
    await openGame(page, { seed, level: 3 });
    const drawn = await page.locator('.minigame-stage').innerHTML();
    await page.evaluate(() => window.minigame!.solve());
    expect(await result(page)).toBe(0);
    return drawn;
  };
  const first = await puzzle('a1b2c3d4');
  expect(await puzzle('a1b2c3d4')).toBe(first);
  expect(await puzzle('0badf00d')).not.toBe(first);
});

test('a pick with two fumbles is sent with them, recorded', async ({ browser }) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, recordVideo: { dir: 'test-results/videos', size: { width: 1280, height: 800 } } });
  const page = await context.newPage();
  await pickTheLock(page, '&minigames=on&minigame-pins=on');
  const game = page.locator('.minigame');
  for (const n of [1, 2]) {
    await page.keyboard.press('Space');
    // A miss drops the last pin; only the timer running out is a fumble.
    await page.mouse.click(640, 400);
    await expect(game).toHaveAttribute('data-phase', 'fumble', { timeout: 15_000 });
    await expect(game.locator('.minigame-say')).toContainText(`fumble ${n}. No AP lost, no noise.`);
    if (n === 1) await page.screenshot({ path: 'screenshots/minigame-pins-fumble.png' });
  }
  await page.evaluate(() => window.minigame!.solve());
  await expect(game).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.heist!.replay())).toBe(`${AT_THE_LOCK}_Spick.a7-5.f2`);
  await expect(page.locator('.heist-log')).toContainText('Safecracker fumbled twice first.');
  await page.waitForTimeout(1500);
  const video = page.video()!;
  await context.close();
  await video.saveAs('screenshots/minigame-pick-two-fumbles.webm');
});

test('a wired fixture forgives two fumbles and the third trips the alarm', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(`/?replay=${AT_THE_LOCK}`);
  await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
  await openGame(page, { level: 3, wired: true, note: 'Wired: third fumble trips the alarm.' });
  const game = page.locator('.minigame');
  for (const n of [1, 2, 3]) {
    await page.keyboard.press('Space');
    await expect(game).toHaveAttribute('data-phase', 'fumble', { timeout: 15_000 });
    if (n < 3) await expect(game.locator('.minigame-wire')).toHaveText(`Wired. Fumbles ${n} of 2 forgiven.`);
  }
  await expect(game).toHaveAttribute('data-tripped', 'true');
  await expect(game.locator('.minigame-say')).toContainText('Fumble 3 on a wired fixture: the alarm is tripped.');
  await page.screenshot({ path: 'screenshots/minigame-pins-wired-trip.png' });
  await page.evaluate(() => window.minigame!.solve());
  expect(await result(page)).toBe(3);
});
