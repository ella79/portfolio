import { test, expect } from '@playwright/test';

test.describe('asset versions', () => {
  // The ?v= token is what makes a deploy reach a browser that has been here
  // before. A page that falls behind the others looks unchanged for anyone with
  // a warm cache, so every page on the shared stylesheet must ask for the same one.
  test('every page asks for the same stylesheet and theme script', async ({ page }) => {
    const versions = async (path: string) => {
      await page.goto(path);
      return page.evaluate(() => ({
        css: (document.querySelector('link[href*="site.css"]') as HTMLLinkElement).getAttribute('href'),
        js: (document.querySelector('script[src*="theme.js"]') as HTMLScriptElement).getAttribute('src'),
      }));
    };

    const home = await versions('/');
    expect(home.css).toMatch(/\?v=/);
    expect(home.js).toMatch(/\?v=/);
    for (const path of ['/qa-suite.html', '/privacy.html', '/terms.html']) {
      const other = await versions(path);
      expect(other.css, path).toBe(home.css);
      expect(other.js, path).toBe(home.js);
    }
  });
});

test.describe('the CV', () => {
  test('is the PDF, and the page that duplicated it is gone', async ({ page }) => {
    const pdf = await page.request.get('/assets/cv/Emanuela-Telescu-CV.pdf');
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()['content-type']).toContain('pdf');

    const gone = await page.request.get('/cv.html');
    expect(gone.status()).toBe(404);
  });
});
