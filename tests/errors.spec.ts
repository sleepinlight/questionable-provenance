import { expect, test, type Page } from '@playwright/test';

// Issue #178: the game's own failures end on something the player can act on,
// never a blank page. The error screen, the flat view when 3D cannot run, and
// the collection wall with storage blocked.
const REPLAY = 'qp1~museum-1~MSF~Smove.pEEEE_Smove.pESSS_end';

async function errorScreen(page: Page) {
  const sheet = page.getByRole('alert');
  await expect(sheet.getByRole('heading', { name: 'Something went wrong' })).toBeVisible();
  return sheet;
}

test('a screen that fails to load shows the error screen with the replay link, and Back to title works', async ({ page }) => {
  // As after a deploy mid-session: the heist screen's chunk is gone.
  await page.route(/\/assets\/heist-[^/]*\.js$/, (route) => route.abort());
  await page.goto(`/?replay=${REPLAY}&view=2d`);
  const sheet = await errorScreen(page);
  await expect(sheet.locator('.error-link')).toHaveText(new RegExp(`replay=${REPLAY.replace(/[~.]/g, '\\$&')}`));
  await expect(sheet.getByText('send this replay link')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Reload' })).toBeVisible();
  await page.screenshot({ path: 'screenshots/error-screen.png' });
  await sheet.getByRole('button', { name: 'Back to title' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Questionable Provenance' })).toBeVisible();
  expect(new URL(page.url()).search).toBe('');
});

test('an uncaught bug takes the screen down and shows the error screen; Reload brings the heist back', async ({ page }) => {
  await page.goto(`/?replay=${REPLAY}&view=2d`);
  await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
  await page.evaluate(() => setTimeout(() => Promise.reject(new Error('a test bug'))));
  const sheet = await errorScreen(page);
  await expect(sheet.getByText('a test bug')).toBeVisible();
  await expect(page.locator('.heist')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Reload' }).click();
  await expect(page.locator('.heist[data-turn="2"]')).toHaveCount(1);
});

test('without WebGL the heist opens on the flat view with a note, keeping the replay', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return /webgl/.test(type) ? null : (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof original;
  });
  await page.goto(`/?replay=${REPLAY}`);
  await expect(page.locator('.view-note')).toHaveText('No 3D on this browser, so the board is drawn flat.');
  await expect(page.locator('.heist[data-turn="2"]')).toHaveCount(1);
  expect(await page.evaluate(() => [Boolean(window.flatView), Boolean(window.board3d)])).toEqual([true, false]);
  const url = new URL(page.url());
  expect([url.searchParams.get('view'), url.searchParams.get('replay')]).toEqual(['2d', REPLAY]);
  await page.screenshot({ path: 'screenshots/no-webgl-flat.png' });
});

test('a 3D view that loses its graphics switches to the flat view mid-heist', async ({ page }) => {
  await page.goto('/?seed=museum-1&crew=MSF');
  await expect(page.locator('.heist[data-busy="false"]')).toHaveCount(1);
  await page.getByRole('button', { name: /End turn/i }).click();
  await expect(page.locator('.heist[data-turn="2"][data-busy="false"]')).toHaveCount(1);
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.board3d canvas')!;
    (canvas.getContext('webgl2') ?? canvas.getContext('webgl'))!.getExtension('WEBGL_lose_context')!.loseContext();
  });
  await expect(page.locator('.view-note')).toHaveText('The 3D view lost its graphics, so the board is drawn flat.');
  await expect(page.locator('.heist[data-turn="2"]')).toHaveCount(1);
  expect(await page.evaluate(() => [Boolean(window.flatView), Boolean(window.board3d)])).toEqual([true, false]);
  expect(new URL(page.url()).searchParams.get('view')).toBe('2d');
});

test('the collection wall opens with storage blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    });
  });
  await page.goto('/?collection');
  await expect(page.getByRole('heading', { name: 'The collection' })).toBeVisible();
  await expect(page.getByText('Nothing on the wall yet.')).toBeVisible();
});
