import { expect, test } from '@playwright/test';

// Issues #209 and #216: the mini-game switches screen at ?switches, linked
// from the title. Each flip saves what the address words in
// src/ui/minigames/setting.ts would, so the rest of the game obeys it. There
// is one game row per game marked ready; with none ready the screen says so.

const FLAGS = 'questionable-provenance.minigames-flags.v1';
const saved = (page: import('@playwright/test').Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), FLAGS);

test('the switches screen flips every mini-game and the title obeys it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Mini-game switches' }).click();
  await expect(page).toHaveURL(/\?switches$/);
  const all = page.getByRole('group', { name: 'All mini-games' });
  await expect(all.getByRole('button', { name: 'off' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Questionable Provenance' })).toBeHidden();

  await all.getByRole('button', { name: 'on' }).click();
  await expect(all.getByRole('button', { name: 'on' })).toHaveAttribute('aria-pressed', 'true');
  expect((await saved(page)).all).toBe(true);

  // Each game's switch saves the same as ?minigame-<game>=off, and comes back on.
  const games = page.locator('.switches-games .switch-row');
  const count = await games.count();
  if (count === 0) await expect(page.locator('.switches-games')).toContainText('No mini-games are ready yet');
  for (let i = 0; i < count; i++) {
    const off = games.nth(i).getByRole('button', { name: 'off' });
    const game = (await off.getAttribute('data-param'))!.slice('minigame-'.length);
    await off.click();
    await expect(off).toHaveAttribute('aria-pressed', 'true');
    expect((await saved(page)).games[game]).toBe(false);
    await games.nth(i).getByRole('button', { name: 'on' }).click();
    expect((await saved(page)).games[game]).toBe(true);
  }
  await page.screenshot({ path: 'screenshots/minigame-switches.png' });

  // The title reads the same switches: its setting row shows only while all mini-games are on.
  await page.getByRole('link', { name: 'Back to the title' }).click();
  await expect(page.locator('.title-minigames')).toBeVisible();
  await page.goto('/?switches');
  await all.getByRole('button', { name: 'off' }).click();
  await expect(page.locator('.switch-held')).toHaveCount(count);
  await page.goto('/');
  await expect(page.locator('.title-minigames')).toHaveCount(0);
});
