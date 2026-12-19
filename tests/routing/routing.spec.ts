import { test, expect } from '@playwright/test';

test.describe('addresses', () => {
  test('an unknown section in the address lands on the not found page', async ({ page }) => {
    await page.goto('/index.html#about5');
    await expect(page).toHaveURL(/404\.html$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('That page does not exist');
  });

  test('an unknown path lands on the not found page', async ({ page }) => {
    const response = await page.request.get('/no-such-page');
    expect(response.status()).toBe(404);
  });

  // Links to the sections the redesign renamed are already out in the world, so they have to keep landing.
  for (const [old, now] of [
    ['about', 'me'],
    ['approach', 'me'],
    ['experience', 'journey'],
    ['work', 'projects'],
  ]) {
    test(`the old #${old} anchor still reaches #${now}`, async ({ page }) => {
      await page.goto(`/index.html#${old}`);
      await expect(page).toHaveURL(new RegExp(`#${now}$`));
      await expect(page.locator(`#${now} h2`).first()).toBeInViewport();
    });
  }
});

/* The envelope in the footer asked for #contact and landed in the middle of
   #projects: the browser jumped while the page above was still short, and the
   fonts and the radar then grew underneath it and carried the target away. */
test.describe('an address that names a section', () => {
  for (const size of [
    { width: 390, height: 660 },
    { width: 1280, height: 800 },
  ]) {
    test(`#contact lands on contact at ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/index.html#contact', { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator('#contact h2').first()).toBeInViewport();
    });
  }

  test('the envelope in the footer of another page reaches contact', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 660 });
    await page.goto('/terms.html');
    await page.locator('.foot-links a[href="index.html#contact"]').click();
    await page.waitForLoadState('load');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('#contact h2').first()).toBeInViewport();
  });
});
