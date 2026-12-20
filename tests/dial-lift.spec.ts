import { expect, test, type Page } from '@playwright/test';

// Issue #72: "Work the dial" (opening a case) and "Lift it level" (taking the
// target), played in the 3D heist with ?minigames=on. Each case plays real
// keys or the game's own solver (window.minigame.solve), and screenshots the
// states SPEC.md section 8 reviews into screenshots/.

/** Museum 1: the Safecracker beside the target's case at 15,18, with 2 AP. */
const AT_THE_CASE = 'qp1~museum-1~MSF~Smove.pEEEE_Smove.pESSS_end_Smove.pSSES_Smove.pSSS_end_end_Smove.pWSSW_Smove.pWSS_end_Smove.pSWSS_Smove.pEES_end';
const CASE = { x: 15, y: 18 };
/** Museum 1 after the crack, the Safecracker next to the open case again. */
const AT_THE_PIECE = `${AT_THE_CASE}_Scrack.a15-18_end_Smove.pNW`;
/** quick-hard-0, a heavy sculpture: the Safecracker has cracked its case at 8,18, with the Muscle beside it too. */
const AT_THE_HEAVY_PIECE =
  'qp1~quick-hard-0~MSG~end_Gmove.pWSSS_end_Smove.pESS_end_Smove.pSSSW_Smove.pSSSW_Gmove.pESSW_Gmove.pSSS_end_Smove.pSSSS_Smove.pESSS_end_Smove.pSSWW_Smove.pWWW_Gmove.pWSSS_Gmove.pSESS_end_Spick.a10-18_Gmove.pSSSW_Gmove.pWWW_end_Smove.pWWNW_Mmove.pEES_Mmove.pSSS_end_Mmove.pSWS_Mmove.pSSW_end_Mmove.pSSS_Mmove.pSES_end_Mmove.pSSS_Mmove.pSWW_end_Mmove.pWWW_Mmove.pWW_Scrack.a8-18_end';
const HEAVY_CASE = { x: 8, y: 18 };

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

/** Open a replay in the 3D view, select a thief by their key and click a tile. */
async function clickAs(page: Page, replay: string, thiefKey: string, tile: { x: number; y: number }, extra = '&minigames=on&minigame-dial=on&minigame-lift=on'): Promise<void> {
  await page.goto(`/?replay=${replay}${extra}`);
  await expect(page.locator('.board3d canvas')).toBeVisible();
  await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
  await page.waitForFunction(() => !!window.board3d);
  await page.keyboard.press(thiefKey);
  const c = await stillCenter(page, tile);
  await page.mouse.move(c.x, c.y);
  await page.mouse.click(c.x, c.y);
}

const replay = (page: Page) => page.evaluate(() => window.heist!.replay());
const solve = (page: Page) => page.evaluate(() => window.minigame!.solve());
const overlay = (page: Page) => page.locator('.minigame');
const stage = (page: Page) => page.locator('.minigame-stage');

test('the dial opens the case by keyboard, by mouse and by its solver', async ({ page }) => {
  test.setTimeout(60_000);
  // Relaxed has no timer, so the slow steps of a headless test cannot run the clock out.
  await page.addInitScript(() => localStorage.setItem('questionable-provenance.minigames.v1', 'relaxed'));
  await clickAs(page, AT_THE_CASE, '2', CASE);
  await expect(overlay(page)).toHaveAttribute('data-phase', 'ready');
  await expect(overlay(page).locator('.minigame-head b')).toHaveText('Work the dial');
  await expect(overlay(page).locator('.minigame-wire')).toContainText('Wired');

  // The first number turns right: step until the glow is brightest, then set it.
  await page.keyboard.press(' ');
  await expect(overlay(page)).toHaveAttribute('data-phase', 'run');
  for (let i = 0; i < 40 && (await stage(page).locator('[data-glow="2"]').count()) === 0; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press(' ');
  await expect(stage(page)).toHaveAttribute('data-set', '1');

  // A real drag turns the dial: a quarter turn clockwise, gripped at the rim.
  const before = Number(await stage(page).getAttribute('data-dial'));
  const box = (await stage(page).boundingBox())!;
  const px = (x: number, y: number) => ({ x: box.x + (x / 420) * box.width, y: box.y + (y / 220) * box.height });
  const from = px(120, 122 - 67);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let a = 1; a <= 10; a++) {
    const p = px(120 + 67 * Math.sin((a * Math.PI) / 20), 122 - 67 * Math.cos((a * Math.PI) / 20));
    await page.mouse.move(p.x, p.y);
  }
  await page.screenshot({ path: 'screenshots/minigame-dial-turning.png' });
  await page.mouse.up();
  expect((before - Number(await stage(page).getAttribute('data-dial')) + 40) % 40).toBe(10);

  await solve(page);
  await expect(overlay(page)).toHaveCount(0);
  await expect.poll(() => replay(page)).toBe(`${AT_THE_CASE}_Scrack.a15-18`);
});

test('every puzzle is solved by its solver at every level, and the same seed is always the same puzzle', async ({ page }) => {
  test.setTimeout(120_000);
  // The flat view: the hook only needs a heist under the panel, and software 3D in CI would slow the other worker's 3D tests.
  await page.goto(`/?replay=${AT_THE_CASE}&minigames=on&minigame-dial=on&minigame-lift=on&view=2d`);
  await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
  /** Open a game over the heist with the test hook, solve it, and return the puzzle it showed. */
  const play = async (game: string, seed: string, level: number): Promise<string> => {
    await page.evaluate((c) => {
      (window as unknown as { done: Promise<number> }).done = window.heist!.minigame(c);
    }, { game, seed, level });
    await expect(overlay(page)).toHaveAttribute('data-phase', 'ready');
    const puzzle = (await stage(page).getAttribute('data-puzzle'))!;
    await solve(page);
    expect(await page.evaluate(() => (window as unknown as { done: Promise<number> }).done)).toBe(0);
    await expect(overlay(page)).toHaveCount(0);
    return puzzle;
  };
  // The dial plays at levels 1 to 3; taking a heavy piece moves the lift a level either way, so 1 to 4.
  for (const [game, levels] of [['dial', [1, 2, 3]], ['lift', [1, 2, 3, 4]]] as const) {
    const puzzles = [];
    for (const level of levels) puzzles.push(await play(game, 'aaaa1111', level));
    expect(await play(game, 'aaaa1111', 2)).toBe(puzzles[1]);
    expect(await play(game, '0badc0de', 2)).not.toBe(puzzles[1]);
    if (game === 'lift') expect(new Set(puzzles).size).toBe(1);
  }
});

test('a dial whose time runs out is a fumble, sent with the crack', async ({ page }) => {
  test.setTimeout(60_000);
  await clickAs(page, AT_THE_CASE, '2', CASE);
  await page.screenshot({ path: 'screenshots/minigame-dial-ready.png' });
  await page.keyboard.press(' ');
  await expect(overlay(page)).toHaveAttribute('data-phase', 'fumble', { timeout: 15_000 });
  await expect(overlay(page).locator('.minigame-wire')).toHaveText('Wired. Fumbles 1 of 2 forgiven.');
  await page.screenshot({ path: 'screenshots/minigame-dial-fumble.png' });
  await solve(page);
  await expect(overlay(page)).toHaveCount(0);
  await expect.poll(() => replay(page)).toBe(`${AT_THE_CASE}_Scrack.a15-18.f1`);
  await expect(page.locator('.heist-log')).toContainText('fumbled once first');
});

test('the third fumble lifting a wired piece trips the alarm, and the piece is still taken', async ({ page }) => {
  test.setTimeout(90_000);
  await clickAs(page, AT_THE_PIECE, '2', CASE);
  await expect(overlay(page).locator('.minigame-head b')).toHaveText('Lift it level');
  await page.screenshot({ path: 'screenshots/minigame-lift-ready.png' });
  for (let n = 1; n <= 3; n++) {
    await page.keyboard.press(' ');
    await expect(overlay(page)).toHaveAttribute('data-phase', 'run');
    await expect(overlay(page)).toHaveAttribute('data-phase', 'fumble', { timeout: 15_000 });
  }
  await expect(overlay(page)).toHaveAttribute('data-tripped', 'true');
  await page.screenshot({ path: 'screenshots/minigame-lift-tripped.png' });
  await solve(page);
  await expect(overlay(page)).toHaveCount(0);
  await expect.poll(() => replay(page)).toBe(`${AT_THE_PIECE}_Stake.f3`);
  await expect(page.locator('.heist')).toHaveAttribute('data-alarm', 'on');
});

test('a heavy piece gives the Muscle wide marks and anyone else narrow ones', async ({ page }) => {
  test.setTimeout(90_000);
  // Relaxed has no timer: the keys and screenshots below would otherwise spend the go's 6 s on a slow CI runner.
  await page.addInitScript(() => localStorage.setItem('questionable-provenance.minigames.v1', 'relaxed'));
  const marks = async (key: string) => {
    await clickAs(page, AT_THE_HEAVY_PIECE, key, HEAVY_CASE);
    await expect(overlay(page).locator('.minigame-head b')).toHaveText('Lift it level');
    await page.keyboard.press(' ');
    // Lift partway with the keyboard, so the picture shows the piece off its hooks.
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp');
    return Number(await stage(page).getAttribute('data-marks'));
  };
  const narrow = await marks('2');
  await page.screenshot({ path: 'screenshots/minigame-lift-narrow.png' });
  const wide = await marks('1');
  await page.screenshot({ path: 'screenshots/minigame-lift-muscle.png' });
  expect(wide).toBeGreaterThan(narrow);
  await solve(page);
  await expect(overlay(page)).toHaveCount(0);
  await expect.poll(() => replay(page)).toBe(`${AT_THE_HEAVY_PIECE}_Mtake`);
});

test('the dial switched off on its own is sent clean', async ({ page }) => {
  test.setTimeout(60_000);
  await clickAs(page, AT_THE_CASE, '2', CASE, '&minigames=on&minigame-dial=off');
  await expect.poll(() => replay(page)).toBe(`${AT_THE_CASE}_Scrack.a15-18`);
  await expect(overlay(page)).toHaveCount(0);
});
