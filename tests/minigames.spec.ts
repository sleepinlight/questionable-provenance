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
