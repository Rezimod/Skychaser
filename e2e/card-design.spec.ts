import { test, expect } from '@playwright/test';

test('choose a capsule, filter the cards and open one', async ({ page }) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/genesis', { waitUntil: 'domcontentloaded' });
  const tiles = page.locator('.gx-grid .gx-tile');
  await expect(tiles.first()).toBeVisible();
  await page.screenshot({ path: 'qa/genesis-desktop.png' });

  await page.locator('.gx-shelf__choose').getByRole('button', { name: /Legend/ }).click();
  await expect(page.locator('.gx-machine__name')).toHaveText('Legend');
  await expect(page.locator('.gx-grid .gx-tile[data-rarity="common"]')).toHaveCount(0);

  await page.getByRole('button', { name: 'Epic', exact: true }).click();
  await expect(tiles).not.toHaveCount(0);
  await expect(page.locator('.gx-grid .gx-tile:not([data-rarity="epic"])')).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Search the set' }).fill('imilac');
  await expect(tiles).toHaveCount(1);
  await page.getByRole('searchbox').fill('no-such-object');
  await expect(page.getByText('No cards match. Try another name or rarity.')).toBeVisible();
  await page.getByRole('searchbox').fill('imilac');

  await tiles.first().click();
  await expect(page).toHaveURL(/\/card\/IMILAC$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Imilac');
  await page.getByRole('button', { name: 'The back of the card' }).click();
  await expect(page.locator('.gx-stage').getByText('Field notes')).toBeVisible();
  await page.getByRole('button', { name: 'See it full screen' }).click();
  await expect(page.getByRole('dialog', { name: 'Imilac' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('no page slides sideways', async ({ page }) => {
  test.setTimeout(180_000);
  for (const width of [360, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ['/', '/genesis', '/card/FLEET-SATURN-V', '/collection', '/faq', '/about']) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      const moved = await page.evaluate(() => {
        window.scrollTo(500, 0);
        return window.scrollX;
      });
      expect(moved, `${path} at ${width}px`).toBe(0);
    }
  }
});
