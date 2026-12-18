import { expect, test } from '@playwright/test';

test('title page shows the navy sheet and the title', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Questionable Provenance' })).toBeVisible();
  const centre = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#sheet')!;
    const [r, g, b] = canvas.getContext('2d')!.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data;
    return [r, g, b];
  });
  expect(centre).toEqual([0x12, 0x26, 0x4a]);
  await page.screenshot({ path: 'screenshots/title.png' });
});
