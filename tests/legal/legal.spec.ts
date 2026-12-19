import { test, expect } from '@playwright/test';

test.describe('legal pages', () => {
  for (const [path, title] of [
    ['/privacy.html', 'Privacy Policy'],
    ['/terms.html', 'Terms of Use'],
  ]) {
    test(`${title} carries the site header and footer`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      /* The seven section links. Counted by their address rather than by being
         every anchor in the bar, because on a phone the CV button is an anchor
         in there too, moved in behind More. */
      await expect(page.locator('.bar .nav a[href*="#"]')).toHaveCount(7);
      await expect(page.locator('.foot [aria-current="page"]')).toHaveText(title);
    });
  }

  test('the privacy policy names the services the site actually uses', async ({ page }) => {
    await page.goto('/privacy.html');
    for (const service of ['Formspree', 'GitHub Pages', 'Google Fonts']) {
      await expect(page.locator('main')).toContainText(service);
    }
    await expect(page.locator('main')).not.toContainText('Google Analytics');
  });
});
