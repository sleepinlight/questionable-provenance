import { expect, test, type Page } from '@playwright/test';

// Issue #5's proof: the hand-made museum in the three.js view from three
// camera positions, and the same winning replay the flat view plays
// (tests/heist.spec.ts), clicked through this view tile by tile, with a
// screenshot per turn.
const MUSEUM_1_WIN =
  'qp1~museum-1~MSF~Smove.pEEEE_Smove.pESSS_end_Smove.pSSES_Smove.pSSS_end_end_Smove.pWSSW_Smove.pWSS_end_Smove.pSWSS_Smove.pEES_end_Scrack.a15-18_end_Smove.pNW_Stake_end_end_Smove.pW_end_end_Smove.pNNEN_Smove.pNNEE_end_Smove.pNNEN_Smove.pNNNW_end_Smove.pNNNN_Smove.pNWWW_end_Smove.pW';

const CARD: Record<string, string> = { M: 'muscle', S: 'safecracker' };
const DELTA: Record<string, [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const START: Record<string, { x: number; y: number }> = { M: { x: 11, y: 1 }, S: { x: 12, y: 1 } };
const URL = '/?seed=museum-1&crew=MSF';

async function settled(page: Page): Promise<void> {
  await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
}

async function tileCenter(page: Page, tile: { x: number; y: number }): Promise<{ x: number; y: number }> {
  return page.evaluate((t) => window.board3d!.tileCenter(t), tile);
}

let stillCalls = 0;

/**
 * Where a tile is once the camera holds still. Selecting a thief pans the
 * camera to them, and on a slow machine a pan can outlast the read, so a
 * click aimed where the tile was lands on its neighbour (#175). Waits until
 * the tile has stayed put for three frames.
 */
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

async function clickTile(page: Page, tile: { x: number; y: number }): Promise<void> {
  const c = await stillCenter(page, tile);
  await page.mouse.move(c.x, c.y);
  await page.mouse.click(c.x, c.y);
}

/** Zoom by wheel notches about a tile, so that tile stays under the pointer. */
async function zoomAt(page: Page, tile: { x: number; y: number }, notches: number): Promise<void> {
  const c = await tileCenter(page, tile);
  await page.mouse.move(c.x, c.y);
  for (let i = 0; i < Math.abs(notches); i++) await page.mouse.wheel(0, notches > 0 ? 120 : -120);
}

async function open(page: Page): Promise<void> {
  await page.goto(URL);
  await expect(page.locator('.board3d canvas')).toBeVisible();
  await expect(page.locator('.heist[data-turn="1"]')).toHaveCount(1);
  await page.waitForFunction(() => !!window.board3d);
}

test('museum 1 in the 3D view from three camera positions', async ({ page }) => {
  // WebGL renders slowly on some machines: on orbs this test has taken 24 to
  // over 30 seconds, against the default limit of 30 (#124).
  test.setTimeout(60_000);
  await open(page);
  await page.screenshot({ path: 'screenshots/board3d-camera-1-whole.png' });

  // Close on the cabinet and the target case: the wheel zooms about the pointer.
  const before = await tileCenter(page, { x: 15, y: 18 });
  await zoomAt(page, { x: 15, y: 18 }, -8);
  const after = await tileCenter(page, { x: 15, y: 18 });
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(2);
  await page.screenshot({ path: 'screenshots/board3d-camera-2-cabinet.png' });

  // Pan by dragging to the van and the street: the grabbed point follows the pointer.
  const van = await tileCenter(page, { x: 12, y: 1 });
  await page.mouse.move(640, 300);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(640 - (van.x - 640) * (i / 10), 300 - (van.y - 400) * (i / 10));
  await page.mouse.up();
  const moved = await tileCenter(page, { x: 12, y: 1 });
  expect(Math.hypot(moved.x - 640, moved.y - 400)).toBeLessThan(120);
  await page.screenshot({ path: 'screenshots/board3d-camera-3-van.png' });
});

test('the winning replay of museum 1 plays through the 3D view and ends on won', async ({ page }) => {
  // Software WebGL in CI renders a frame in about 300 ms, so the walks take a while.
  test.setTimeout(180_000);
  await open(page);
  const pos = { M: { ...START.M! }, S: { ...START.S! } } as Record<string, { x: number; y: number }>;
  const shot = async () => {
    const turn = await page.locator('.heist').getAttribute('data-turn');
    await page.screenshot({ path: `screenshots/board3d-turn-${String(turn).padStart(2, '0')}.png` });
  };
  // Turn 1 with the Safecracker selected and the next-turn forecast on.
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
      tile = { x: 15, y: 18 };
    }
    await clickTile(page, tile);
    await settled(page);
  }

  await expect(page.locator('.heist')).toHaveAttribute('data-status', 'won');
  await expect(page.locator('.heist')).toHaveAttribute('data-turn', '14');
  const played = await page.evaluate(() => window.heist!.replay());
  expect(played.split('_')).toHaveLength(MUSEUM_1_WIN.split('_').length);
  await page.screenshot({ path: 'screenshots/board3d-won.png' });
});

test('rooms rise from the sheet the first time they are seen', async ({ page }) => {
  // At the van the crew has seen into no room yet (SPEC.md 3.10), so every room is a drawing.
  await page.goto('/?seed=museum-1&crew=MSF');
  await expect(page.locator('.heist[data-turn="1"]')).toHaveCount(1);
  await page.waitForFunction(() => !!window.board3d);
  await page.screenshot({ path: 'screenshots/board3d-rise-1-unsurveyed.png' });
  // The Safecracker walks to the store's locked door; the store rises.
  await page.locator('[data-thief="safecracker"]').click();
  await clickTile(page, { x: 9, y: 2 });
  await settled(page);
  await clickTile(page, { x: 7, y: 4 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: 'screenshots/board3d-rise-2-rising.png' });
  await settled(page);
  await page.screenshot({ path: 'screenshots/board3d-rise-3-store-up.png' });
});

test('a replay in the URL loads in the 3D view', async ({ page }) => {
  await page.goto(`/?replay=${MUSEUM_1_WIN}`);
  await expect(page.locator('.board3d canvas')).toBeVisible();
  await expect(page.locator('.heist')).toHaveAttribute('data-status', 'won');
});

// The alarm-escape replay (src/sim/heist.test.ts) one move short of the van:
// the alarm runs, so the palette turns red and the police countdown shows.
const ALARM_RUNNING = 'qp1~museum-1~MSF~Smove.pEEEE_Smove.pESSS_end_Smove.pSSES_Smove.pSSS_end_end_Smove.pWSSW_Smove.pWSS_end_Smove.pSWSS_Smove.pEES_end_Scrack.a15-18_end_Smove.pNW_Stake_end_Smove.pW_Smove.pNNWW_end_Smove.pNNNE_Smove.pEEEE_end_Smove.pEEEE_Smove.pESSS_end_end_end_end_end_end_end_end_end_end_end_end_end_end_Smove.pNNNW_Smove.pWWWW_end_Smove.pNNWN_Smove.pNNNE_end_Smove.pNNNN_Smove.pNWWW_end';

test('the alarm changes the palette and shows the police countdown', async ({ page }) => {
  await page.goto(`/?replay=${ALARM_RUNNING}`);
  await expect(page.locator('.heist')).toHaveAttribute('data-alarm', 'on');
  await expect(page.locator('.heist-clock.alarm')).toHaveText(/Police in \d+/);
  await page.waitForFunction(() => !!window.board3d);
  await expect(page.locator('.board3d[data-alarm="true"]')).toHaveCount(1);
  await page.screenshot({ path: 'screenshots/board3d-alarm.png' });
  await page.goto(`/?replay=${ALARM_RUNNING}&view=2d`);
  await expect(page.locator('.heist')).toHaveAttribute('data-alarm', 'on');
  await page.screenshot({ path: 'screenshots/heist-alarm.png' });
});

// Museum 1 one end-turn before guard g1, hunting under the alarm, catches the
// Forger in the gallery while the Muscle and the Safecracker wait in the van (#182).
const FORGER_CAUGHT =
  'qp1~museum-1~MSF~Fmove.pEES_Fmove.pEEEE_end_Fmove.pSSW_end_Fmove.pWSS_Fmove.pWWWW_end_Fmove.pWWWS_Fmove.pNEES_end';

test('an arrest shows a pop-up naming the thief before they leave the board', async ({ page }) => {
  await page.goto(`/?replay=${FORGER_CAUGHT}`);
  await page.waitForFunction(() => !!window.board3d);
  await settled(page);
  // Zoom, as pixels between two tiles: the arrest eases in, and a skip must leave it as it was.
  const spacing = () =>
    page.evaluate(() => {
      const a = window.board3d!.tileCenter({ x: 5, y: 5 }), b = window.board3d!.tileCenter({ x: 15, y: 5 });
      return Math.hypot(b.x - a.x, b.y - a.y);
    });
  const before = await spacing();
  await page.getByRole('button', { name: /End turn/i }).click();
  const card = page.locator('.board3d-arrest');
  await expect(card).toHaveText(/Arrested!\s*The Forger has been removed from play\./);
  // The arrest plays inside the step: the screen is still busy, so the thief is still drawn.
  await expect(page.locator('.heist')).toHaveAttribute('data-busy', 'true');
  // Wait for the zoom, not a fixed time: on a slow CI renderer GSAP's clock runs
  // behind the wall clock (#210). The card holds well past the zoom's end.
  await expect.poll(spacing, { timeout: 15_000 }).toBeGreaterThan(before * 1.2);
  await expect(card).toHaveCount(1);
  await page.screenshot({ path: 'screenshots/board3d-arrest.png' });
  await page.keyboard.press('Space');
  await settled(page);
  expect(Math.abs((await spacing()) - before)).toBeLessThan(1);
  await expect(card).toHaveCount(0);
  await expect(page.locator('.heist-arrested')).toHaveText('Arrested: Forger');
});

test('the night clock shows from the first turn', async ({ page }) => {
  await page.goto('/?seed=museum-1&crew=MSF');
  await expect(page.locator('.heist-clock')).toHaveText('Day shift in 21');
  await page.waitForFunction(() => !!window.board3d);
  await page.screenshot({ path: 'screenshots/board3d-clock.png' });
});
