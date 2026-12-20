import { expect, test, type Page } from '@playwright/test';

// Issue #76: the getaway chase, behind its own feature switch (?minigame-run,
// off by default even with ?minigames=on). Off, a new heist plays as on main:
// the police arriving loses it. On, the police start the getaway and each
// thief close to the van plays "Run for the van", with one try.
//
// The runs play in the flat view: the game is timed, and the 3D view keeps a
// slow machine's main thread too busy for the solver's presses to land on time.

/** Museum 1 with the chase on, one turn before the police: the Forger and the Safecracker, who holds the piece, are near the van. */
const BEFORE_POLICE =
  'qp1~museum-1~MSFg~Smove.pEEEE_Smove.pESSS_end_Smove.pSSES_Smove.pSSS_end_end_Smove.pWSSW_Smove.pWSS_end_Smove.pSWSS_Smove.pEES_end_Scrack.a15-18_end_Smove.pNW_Stake_end_Smove.pW_Smove.pNNWW_end_Smove.pNNNE_Smove.pEEEE_end_Smove.pEEEE_Smove.pESSS_end_end_end_end_end_end_end_end_end_end_end_end_end_end_Smove.pNNNW_Smove.pWWWW_end_Smove.pNNWN_Smove.pNNNE_end_Smove.pNNNN_Smove.pNWWW_end_Sknock_Fmove.pSS_Mmove.pE_end_Mmove.pE';
const CHASE = '&minigames=on&minigame-run=on';

/** Load the heist and end the turn: the police arrive. */
async function police(page: Page, replay: string, extra = CHASE): Promise<void> {
  await page.goto(`/?view=2d&replay=${replay}${extra}`);
  await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
  await page.keyboard.press('Enter');
}

/** The open run's drawing at its start, to compare courses. */
async function course(page: Page): Promise<string> {
  await expect(page.locator('.minigame[data-phase="ready"]')).toHaveCount(1);
  return page.locator('.minigame-stage').innerHTML();
}

/** Play the open run to its end with the game's own solver. */
async function solve(page: Page): Promise<void> {
  // A fresh run, not the last one while it closes.
  await page.waitForFunction(() => window.minigame?.game === 'run' && window.minigame.phase() === 'ready');
  await page.evaluate(() => window.minigame!.solve());
}

test('the chase switch decides whether a new heist plays it, and the replay records it', async ({ page }) => {
  const replayAt = async (url: string) => {
    await page.goto(url);
    await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
    return page.evaluate(() => window.heist!.replay());
  };
  expect(await replayAt('/?seed=museum-1&crew=MSF&view=2d')).toBe('qp1~museum-1~MSF~');
  // The master switch alone does not turn the chase on: it has its own switch, off by default.
  expect(await replayAt('/?seed=museum-1&crew=MSF&view=2d&minigames=on')).toBe('qp1~museum-1~MSF~');
  expect(await replayAt(`/?seed=museum-1&crew=MSF&view=2d${CHASE}`)).toBe('qp1~museum-1~MSFg~');
});

test('without the chase the police lose the heist, as on main', async ({ page }) => {
  await police(page, BEFORE_POLICE.replace('~MSFg~', '~MSF~'));
  await expect(page.locator('.heist[data-status="lost"]')).toHaveCount(1);
  await expect(page.locator('.minigame')).toHaveCount(0);
  await expect(page.locator('.heist-banner')).toContainText('The police arrived. Everyone outside the van was arrested.');
});

test('with the chase, each runner plays Run for the van, and the solver wins both: a win by getaway', async ({ page }) => {
  test.setTimeout(60_000);
  await police(page, BEFORE_POLICE);
  await expect(page.locator('.heist[data-status="getaway"]')).toHaveCount(1);
  await expect(page.locator('.minigame-head')).toContainText('Forger');
  await page.screenshot({ path: 'screenshots/getaway-ready.png' });
  await solve(page);
  await expect(page.locator('.minigame-head')).toContainText('Safecracker');
  await solve(page);
  await expect(page.locator('.heist[data-status="won"]')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => window.heist!.replay())).toBe(`${BEFORE_POLICE}_end_Frun_Srun`);
  await expect(page.locator('.debrief')).toContainText('Getaway: police at the door');
  await page.screenshot({ path: 'screenshots/getaway-won.png' });
});

test('a link that stops in the getaway opens the next run at once', async ({ page }) => {
  await page.goto(`/?view=2d&replay=${BEFORE_POLICE}_end_Frun${CHASE}`);
  await expect(page.locator('.heist[data-status="getaway"]')).toHaveCount(1);
  await expect(page.locator('.minigame-head')).toContainText('Safecracker');
});

test('the same sprint is the same course every time, and Relaxed still wins', async ({ page }) => {
  test.setTimeout(60_000);
  await police(page, BEFORE_POLICE);
  const first = await course(page);
  await police(page, BEFORE_POLICE);
  expect(await course(page)).toBe(first);
  // The Safecracker's sprint starts elsewhere, so it is another course.
  await solve(page);
  expect(await course(page)).not.toBe(first);

  await page.evaluate(() => localStorage.setItem('questionable-provenance.minigames.v1', 'relaxed'));
  await police(page, BEFORE_POLICE);
  await expect(page.locator('.minigame-timer')).toBeHidden();
  await solve(page);
  await solve(page);
  await expect(page.locator('.heist[data-status="won"]')).toHaveCount(1);
});

test('a stumble has no second try: the runner is arrested, and the holder stumbling loses the heist', async ({ page }) => {
  test.setTimeout(60_000);
  await police(page, BEFORE_POLICE);
  // Start, then jump at once: far too soon.
  await expect(page.locator('.minigame[data-phase="ready"]')).toHaveCount(1);
  await page.keyboard.press('Space');
  await page.keyboard.press('Space');
  await expect(page.locator('.minigame[data-phase="over"]')).toHaveCount(1, { timeout: 10_000 });
  await expect(page.locator('.minigame-say')).toHaveText('Time ran out. Jumped too soon. Caught.');
  await expect(page.locator('.minigame-go')).toContainText('Continue');
  await page.screenshot({ path: 'screenshots/getaway-caught.png' });
  await page.keyboard.press('Space');
  await expect(page.locator('.minigame-head')).toContainText('Safecracker');
  await page.keyboard.press('Space');
  await page.keyboard.press('Space');
  await expect(page.locator('.minigame[data-phase="over"]')).toHaveCount(1, { timeout: 10_000 });
  await page.keyboard.press('Space');
  await expect(page.locator('.heist[data-status="lost"]')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => window.heist!.replay())).toBe(`${BEFORE_POLICE}_end_Frun.f1_Srun.f1`);
  await expect(page.locator('.heist-banner')).toContainText('stumbled in the getaway with the piece');
});

test('the solver wins Run for the van at every level, over several courses', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(`/?view=2d&seed=museum-1&crew=MSF${CHASE}`);
  await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
  for (const level of [1, 2, 3]) {
    for (const seed of ['0a1b2c3d', '7f00e1a9', 'c0ffee42']) {
      const fumbles = page.evaluate(({ level, seed }) => window.heist!.minigame({ game: 'run', level, seed, once: true, forgiven: 0 }), { level, seed });
      await solve(page);
      expect(await fumbles, `level ${level}, seed ${seed}`).toBe(0);
    }
  }
});
