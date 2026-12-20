import { readdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// Issue #74: "Check the fake", the Forger's swap (SPEC.md 3.11), behind the
// mini-game flags (src/ui/minigames/setting.ts). Museum 1's target case is
// wired, so a third fumble trips the alarm and the swap still happens.

/** The Forger beside museum 1's target case with 2 AP, from the checked-in Forger ghost win. */
const AT_THE_CASE =
  'qp1~museum-1~MSF~Fmove.pEEEE_Fmove.pSSS_end_Fmove.pSSES_Fmove.pSSS_end_end_Fmove.pWSSW_Fmove.pWSS_end_Fmove.pSWSS_Fmove.pE_end';
const CASE = { x: 15, y: 18 };

/** Every museum a checked-in win takes the Forger to the target in, cut just before her swap. */
const SWAPS = [
  { museum: 'museum-1', replay: AT_THE_CASE, case: CASE },
  {
    museum: 'museum-2',
    replay:
      'qp1~museum-2~GSF~Smove.pEEEE_Smove.pSSS_Fmove.pEEES_Fmove.pS_end_Gmove.pEEEE_Spick.a19-5_Fmove.pSSSS_Fmove.pSSSW_end_Gmove.pESS_Fmove.pWSSE_Fmove.pEESE_end_Gmove.pSSSS_Fmove.pEESS_Fmove.pSWWW_end_Gmove.pSSSW_Fmove.pWWWW_Fmove.pWWWW_end_Gmove.pWSSE_Fmove.pWSSE_Fmove.pE_end_Gmove.pEESE_Gmove.pEESS_end_Gmove.pSWWW_Gmove.pWWWW_end_Gmove.pWWWW_Gmove.pWSSE_end_Gmove.pSSS_end_Gmove.pNN_Gchat.a13-19_Fmove.pE_end_Gchat.a13-19_Fmove.pSSS_end_Gchat.a13-19',
    case: { x: 13, y: 21 },
  },
];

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

/** Open the heist at the case in the 3D view, select the Forger and click the case to swap. */
async function swap(page: Page, extra = '', at = SWAPS[0]!): Promise<void> {
  await page.goto(`/?replay=${at.replay}${extra}`);
  await expect(page.locator('.board3d canvas')).toBeVisible();
  await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
  await page.waitForFunction(() => !!window.board3d);
  await page.keyboard.press('3');
  const c = await stillCenter(page, at.case);
  await page.mouse.move(c.x, c.y);
  await page.mouse.click(c.x, c.y);
}

const replay = (page: Page) => page.evaluate(() => window.heist!.replay());

test('with the mini-games flag off, a swap is sent clean', async ({ page }) => {
  test.setTimeout(60_000);
  await swap(page);
  await expect(page.locator('.minigame')).toHaveCount(0);
  await expect.poll(() => replay(page)).toBe(`${AT_THE_CASE}_Fswap`);
});

test('with its own switch off, a swap is sent clean', async ({ page }) => {
  test.setTimeout(60_000);
  await swap(page, '&minigames=on&minigame-fake=off');
  await expect(page.locator('.minigame')).toHaveCount(0);
  await expect.poll(() => replay(page)).toBe(`${AT_THE_CASE}_Fswap`);
});

// The game is not marked ready (#216), so all mini-games on is not enough: it
// plays only where its own switch is on. Drop this test when it is marked ready.
test('not ready yet: with all mini-games on, a swap is sent clean', async ({ page }) => {
  test.setTimeout(60_000);
  await swap(page, '&minigames=on');
  await expect(page.locator('.minigame')).toHaveCount(0);
  await expect.poll(() => replay(page)).toBe(`${AT_THE_CASE}_Fswap`);
});

for (const at of SWAPS) {
  test(`${at.museum}: the swap is the same puzzle every time, and the solver wins it`, async ({ page }) => {
    test.setTimeout(90_000);
    const pictures = () => page.locator('.minigame svg image').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
    await swap(page, '&minigames=on&minigame-fake=on', at);
    await expect(page.getByRole('dialog', { name: 'Check the fake' })).toBeVisible();
    const first = await pictures();
    expect(first).toHaveLength(2);
    expect(first[1]).not.toBe(first[0]);

    await swap(page, '', at);
    await expect(page.getByRole('dialog', { name: 'Check the fake' })).toBeVisible();
    expect(await pictures()).toEqual(first);
    await page.evaluate(() => window.minigame!.solve());
    await expect(page.locator('.minigame')).toHaveCount(0);
    await expect.poll(() => replay(page)).toBe(`${at.replay}_Fswap`);
  });
}

/** Every museum the game ships, read from the museum folders. */
const MUSEUMS = ['src/sim/museums', 'src/sim/museums/saved'].flatMap((dir) =>
  readdirSync(dir).filter((f) => f.endsWith('.txt')).map((f) => f.slice(0, -4)),
);
/** Puzzle seeds to try on each museum's piece at each level. */
const SEEDS = ['1f2e3d4c', '9e3779b9', 'c0ffee11'];

/** Open "Check the fake" through the heist's test hook and return its two pictures. */
async function openFake(page: Page, seed: string, level: number): Promise<{ done: Promise<number>; pictures: (string | null)[] }> {
  const done = page.evaluate(([seed, level]) => window.heist!.minigame({ game: 'fake', seed, level }), [seed, level] as const);
  await expect(page.getByRole('dialog', { name: 'Check the fake' })).toBeVisible();
  const pictures = await page.locator('.minigame svg image').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  return { done, pictures };
}

for (const museum of MUSEUMS) {
  test(`${museum}: every puzzle on its piece is solved at every level, and a seed is always the same puzzle`, async ({ page }) => {
    test.setTimeout(120_000);
    const load = async () => {
      await page.goto(`/?replay=qp1~${museum}~MSF~end`);
      await page.waitForFunction(() => !!window.heist);
    };
    await load();
    const seen: Record<string, (string | null)[]> = {};
    for (const level of [1, 2, 3]) {
      for (const seed of SEEDS) {
        const { done, pictures } = await openFake(page, seed, level);
        seen[`${seed}:${level}`] = pictures;
        await page.keyboard.press('Space');
        await page.evaluate(() => window.minigame!.solve());
        expect(await done).toBe(0);
      }
    }
    // A fresh page draws every puzzle again from nothing: the same seed gives the same piece and fake.
    await load();
    for (const level of [1, 3]) {
      const { done, pictures } = await openFake(page, SEEDS[0]!, level);
      expect(pictures).toEqual(seen[`${SEEDS[0]}:${level}`]);
      await page.evaluate(() => window.minigame!.solve());
      await done;
    }
  });
}

test('the solver checks the fake, and a miss says so', async ({ page }) => {
  test.setTimeout(60_000);
  await swap(page, '&minigames=on&minigame-fake=on');
  const box = page.getByRole('dialog', { name: 'Check the fake' });
  await expect(box).toBeVisible();
  await expect(box).toContainText('Wired. Fumbles 0 of 2 forgiven.');
  await page.screenshot({ path: 'screenshots/fake-ready.png' });

  await page.keyboard.press('Space');
  await expect(box).toHaveAttribute('data-phase', 'run');
  // A click on the fake's frame corner is never a difference.
  const stage = (await box.locator('svg').boundingBox())!;
  await page.mouse.click(stage.x + stage.width * 0.53, stage.y + stage.height * 0.12);
  await expect(box).toContainText('Nothing different there.');
  await page.screenshot({ path: 'screenshots/fake-miss.png' });

  await page.evaluate(() => window.minigame!.solve());
  await expect(page.locator('.minigame')).toHaveCount(0);
  await expect.poll(() => replay(page)).toBe(`${AT_THE_CASE}_Fswap`);
});

test('three fumbles on the wired case trip the alarm, and the swap still happens', async ({ page }) => {
  test.setTimeout(120_000);
  await swap(page, '&minigames=on&minigame-fake=on');
  const box = page.getByRole('dialog', { name: 'Check the fake' });
  await expect(box).toBeVisible();
  for (const n of [1, 2, 3]) {
    await page.keyboard.press('Space');
    await expect(box).toHaveAttribute('data-phase', 'fumble', { timeout: 20_000 });
    if (n === 2) await expect(box).toContainText('Fumbles 2 of 2 forgiven.');
  }
  await expect(box).toHaveAttribute('data-tripped', 'true');
  await expect(box).toContainText('Alarm tripped.');
  await page.screenshot({ path: 'screenshots/fake-tripped.png' });

  await page.evaluate(() => window.minigame!.solve());
  await expect(page.locator('.minigame')).toHaveCount(0);
  await expect.poll(() => replay(page)).toBe(`${AT_THE_CASE}_Fswap.f3`);
  await expect(page.locator('.heist')).toContainText('fumbled 3 times first');
});
