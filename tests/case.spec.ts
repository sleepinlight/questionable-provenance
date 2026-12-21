import { expect, test } from '@playwright/test';

// Issue #11: the title, case the joint (#66's crew pick plus the floor plan
// and its hints) and the debrief, at fixed seeds.

const MUSEUM_1_WIN =
  'qp1~museum-1~MSF~Smove.pEEEE_Smove.pESSS_end_Smove.pSSES_Smove.pSSS_end_end_Smove.pWSSW_Smove.pWSS_end_Smove.pSWSS_Smove.pEES_end_Scrack.a15-18_end_Smove.pNW_Stake_end_end_Smove.pW_end_end_Smove.pNNEN_Smove.pNNEE_end_Smove.pNNEN_Smove.pNNNW_end_Smove.pNNNN_Smove.pNWWW_end_Smove.pW';

test('the title lists the daily heist, the saved museums with their size and difficulty, the tutorials and the wall', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Daily heist #\d+/ })).toBeVisible();
  // The random museum and its pickers wait for the generator (#10, #193).
  await expect(page.getByRole('button', { name: 'Random museum' })).toHaveCount(0);
  await expect(page.locator('.title-museum')).toHaveCount(6);
  await expect(page.locator('.title-museum').first()).toContainText('quick · easy');
  // Every saved museum but the two vetted for the demo is marked beta (#225).
  await expect(page.locator('.title-museum .title-beta')).toHaveCount(4);
  await expect(page.locator('.title-museum', { hasText: 'The Calstead Collection' }).locator('.title-beta')).toHaveCount(0);
  await page.screenshot({ path: 'screenshots/title-screen.png' });
  await page.getByRole('button', { name: /The Vellgarth Museum/ }).click();
  await expect(page).toHaveURL(/\?seed=quick-hard-0$/);
  await page.goto('/');
  await page.getByRole('button', { name: /The Halloran Annexe/ }).click();
  await expect(page).toHaveURL(/\?seed=museum-1$/);
  await expect(page.locator('.case-card')).toHaveCount(6);
});

test('the plan marks who answers each obstacle; a full crew starts the heist', async ({ page }) => {
  await page.goto('/?seed=museum-1');
  await expect(page.locator('.case-board canvas')).toBeVisible();
  // Hints come from the plan: the locked store door and the case.
  await expect(page.locator('.case-ob')).toHaveCount(2);
  await expect(page.locator('.case-ob').first()).toContainText('Safecracker: pick lock');
  await expect(page.locator('[data-thief="forger"] .case-uses')).toHaveText(/swap fake/);
  await page.screenshot({ path: 'screenshots/case-empty.png' });

  // Pointing at a thief dims what they cannot answer.
  await page.locator('[data-thief="forger"]').hover();
  await expect(page.locator('.case-ob.dim')).toHaveCount(1);
  await page.screenshot({ path: 'screenshots/case-focus-forger.png' });

  // Thieves the simulation has not registered cannot be picked. Which ones those are changes as thieves land.
  const locked = page.locator('.case-card.locked').first();
  if (await locked.count()) {
    await locked.click({ force: true });
    await expect(locked).toHaveAttribute('aria-pressed', 'false');
  }

  const go = page.locator('.case-go');
  for (const k of ['muscle', 'safecracker']) await page.locator(`[data-thief="${k}"]`).click();
  await expect(go).toBeDisabled();
  await expect(go).toHaveText('Pick 1 more');
  await page.locator('[data-thief="forger"]').click();
  await expect(page.locator('.case-count')).toHaveText('3 of 3');
  await expect(go).toHaveText('Start the heist');
  await page.screenshot({ path: 'screenshots/case-full.png' });
  await go.click();
  await expect(page).toHaveURL(/seed=museum-1&crew=MSF/);
  await expect(page.locator('.crew-button')).toHaveCount(3);
});

test('the 3D view is built, destroyed and built again without a reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=museum-1');
  for (const k of ['muscle', 'safecracker', 'forger']) await page.locator(`[data-thief="${k}"]`).click();
  await page.locator('.case-go').click();
  await expect(page.locator('.heist .board3d canvas')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.case .board3d canvas')).toBeVisible();
  // One board, no heist left behind, and its key listener gone.
  await expect(page.locator('.board3d')).toHaveCount(1);
  await expect(page.locator('.heist')).toHaveCount(0);
  expect(await page.evaluate(() => window.heist)).toBeUndefined();
  await page.goForward();
  await expect(page.locator('.heist .board3d canvas')).toBeVisible();
  await expect(page.locator('.board3d')).toHaveCount(1);
  await page.screenshot({ path: 'screenshots/heist-rebuilt.png' });
  expect(errors).toEqual([]);
});

test('the heist needs a crew from the picker', async ({ page }) => {
  await page.goto('/?seed=museum-1&crew=');
  await expect(page.locator('.heist-error')).toHaveText(/No crew picked/);
});

/** MUSEUM_1_WIN without its last move: the Safecracker stands at 7,2 with the piece, one move from the van. */
const ONE_MOVE_LEFT = MUSEUM_1_WIN.replace(/_Smove\.pW$/, '');

/** Play the winning move by hand: select the Safecracker and click the van tile at 13,1. */
async function playLastMove(page: import('@playwright/test').Page): Promise<void> {
  await page.goto(`/?replay=${ONE_MOVE_LEFT}&view=2d`);
  await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
  await page.keyboard.press('2');
  const c = await page.evaluate(() => window.flatView!.tileCenter({ x: 13, y: 1 }));
  await page.mouse.move(c.x, c.y);
  await page.mouse.click(c.x, c.y);
}

test('a heist won here ends on the debrief: score, other crews, the share line, and the piece in the collection', async ({ page }) => {
  await playLastMove(page);
  const debrief = page.locator('.debrief');
  await expect(debrief).toBeVisible();
  await expect(debrief.locator('.debrief-score .total')).toContainText('1220');
  await expect(debrief.locator('.debrief-best')).toHaveText('First win for this crew here.');
  // How many crews can win depends on how many thieves are built, so check the line's form, not its count.
  // A worker counts them (#113): the line says it is counting, then fills in.
  await expect(debrief.locator('.debrief-others')).toHaveText(
    /^(Yours is the only crew there is to pick for now\.|None of the other \d+ crews could pull this off\.|\d+ other crews? can pull this off\.)$/,
    { timeout: 20_000 },
  );
  await expect(debrief.locator('.debrief-share code')).toHaveText('Questionable Provenance museum-1 · Muscle / Safecracker / Forger · 14 turns · ghost');
  await page.screenshot({ path: 'screenshots/debrief.png' });
  await page.goto('/?collection');
  await expect(page.locator('.wall-piece')).toHaveCount(1);
});

test('the collection hangs the piece the debrief named, from the museum target line (#131)', async ({ page }) => {
  await playLastMove(page);
  await expect(page.locator('.debrief figcaption')).toHaveText('Quiet Arithmetic No. 4, Ines Marchetti');
  await page.goto('/?collection');
  await expect(page.locator('.wall-piece')).toHaveCount(1);
  await expect(page.locator('.wall-title')).toHaveText('Quiet Arithmetic No. 4');
  await expect(page.locator('.wall-artist')).toHaveText('Ines Marchetti, 1971');
  await expect(page.locator('.wall-note')).toHaveText('Oil on board. A coral arch on a teal column, with an ochre corner keeping score.');
  await expect(page.locator('.wall-medium')).toHaveCount(0);
  await page.screenshot({ path: 'screenshots/collection-after-win.png' });
});

test('a finished replay loaded from a link shows the debrief but records nothing', async ({ page }) => {
  await page.goto(`/?replay=${MUSEUM_1_WIN}&view=2d`);
  await expect(page.locator('.debrief-best')).toHaveText(/A replay: watched, not stolen/);
  expect(await page.evaluate(() => [localStorage.getItem('questionable-provenance.collection.v1'), localStorage.getItem('questionable-provenance.best.v1')])).toEqual([null, null]);
  await page.screenshot({ path: 'screenshots/debrief-replay.png' });
});

test('a win played after undoing into a loaded replay is recorded', async ({ page }) => {
  // The link ends with a step north that the player takes back before winning another way.
  await page.goto(`/?replay=${ONE_MOVE_LEFT}_Smove.pN&view=2d`);
  await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
  await page.keyboard.press('z');
  await expect(page.locator('.heist-message')).toHaveText('Move undone.');
  await page.keyboard.press('2');
  const c = await page.evaluate(() => window.flatView!.tileCenter({ x: 13, y: 1 }));
  await page.mouse.move(c.x, c.y);
  await page.mouse.click(c.x, c.y);
  await expect(page.locator('.debrief-best')).toHaveText('First win for this crew here.');
  await page.goto('/?collection');
  await expect(page.locator('.wall-piece')).toHaveCount(1);
});

test('the debrief still shows when storage refuses the write', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await playLastMove(page);
  await expect(page.locator('.debrief-best')).toHaveText(/Could not save this win/);
  await expect(page.locator('.debrief-share code')).toContainText('14 turns · ghost');
});

test('the crew checks come from the crews worker, never the page itself (#113)', async ({ page }) => {
  // A worker that never answers: neither screen may work the answer out on the main thread instead.
  await page.addInitScript(() => {
    window.Worker = class {
      onmessage: unknown = null;
      postMessage(): void {}
      terminate(): void {}
    } as unknown as typeof Worker;
  });
  await page.goto('/?seed=museum-1&view=2d');
  for (const k of ['muscle', 'safecracker', 'forger']) await page.locator(`[data-thief="${k}"]`).click();
  await expect(page.locator('.case-go')).toHaveText('Checking the crew…');
  await expect(page.locator('.case-go')).toBeDisabled();
  await page.screenshot({ path: 'screenshots/case-checking.png' });

  await playLastMove(page);
  await expect(page.locator('.debrief')).toBeVisible();
  await expect(page.locator('.debrief-others')).toHaveText('Counting the other crews…');
});

test('a crew the report says cannot win is blocked, and its suggestion seats the crew to try (#169)', async ({ page }) => {
  // Every trio wins museum 1, so a stub worker reports one that cannot: the screen shows what it is told.
  await page.addInitScript(() => {
    const key = (c: string[]) => [...c].sort().join('+');
    window.Worker = class {
      onmessage: ((e: { data: unknown }) => void) | null = null;
      postMessage(q: { crew: string[] | null }): void {
        if (!q.crew) return;
        const crew = q.crew;
        const canWin = key(crew) !== key(['muscle', 'safecracker', 'forger']);
        const suggestion = canWin ? null : ['muscle', 'safecracker', 'grifter'];
        setTimeout(() => this.onmessage?.({ data: { crew, report: { canWin, suggestion, others: 1, crews: 20 } } }), 0);
      }
      terminate(): void {}
    } as unknown as typeof Worker;
  });
  await page.goto('/?seed=museum-1&view=2d');
  for (const k of ['forger', 'muscle', 'safecracker']) await page.locator(`[data-thief="${k}"]`).click();
  await expect(page.locator('.case-go')).toHaveText('This crew cannot win here');
  await expect(page.locator('.case-go')).toBeDisabled();
  await expect(page.locator('.case-suggest')).toContainText('Try ');
  await page.screenshot({ path: 'screenshots/case-blocked.png' });

  await page.locator('.case-suggest').click();
  await expect(page.locator('.case-go')).toHaveText('Start the heist');
  await expect(page.locator('.case-suggest')).toHaveCount(0);
});

test('a crews worker that fails leaves neither screen waiting (#113)', async ({ page }) => {
  // A worker that fails to load: the crew may start, and the debrief drops the line.
  await page.addInitScript(() => {
    window.Worker = class {
      onmessage: unknown = null;
      onerror: ((e: unknown) => void) | null = null;
      postMessage(): void {
        setTimeout(() => this.onerror?.(new Event('error')), 0);
      }
      terminate(): void {}
    } as unknown as typeof Worker;
  });
  await page.goto('/?seed=museum-1&view=2d');
  for (const k of ['muscle', 'safecracker', 'forger']) await page.locator(`[data-thief="${k}"]`).click();
  await expect(page.locator('.case-go')).toHaveText('Start the heist');

  await playLastMove(page);
  await expect(page.locator('.debrief')).toBeVisible();
  await expect(page.locator('.debrief-others')).toHaveText('');
});
