import { test, expect } from '@playwright/test';

import { navClick, navMore } from '../utils';

/* iPhone 13 in Safari, with the browser's own bars on screen: 390 wide and
   about 660 tall. The bar used to put 460px of menu inside 348px of screen
   here, with Reads and Contact past the right edge under a fade. */
test.describe('the bar on a phone', () => {
  test.use({ viewport: { width: 390, height: 660 } });

  test('the menu fits the screen, with nothing past its right edge', async ({ page }) => {
    await page.goto('/');
    const fit = await page.evaluate(() => {
      const nav = document.getElementById('nav')!;
      return {
        hidden: nav.scrollWidth - nav.clientWidth,
        bar: document.getElementById('bar')!.offsetHeight,
      };
    });
    expect(fit.hidden, 'the menu scrolls sideways').toBe(0);
    expect(fit.bar, 'the bar eats more of the screen than it used to').toBeLessThanOrEqual(104);
  });

  test('the five first sections are on show, each big enough to tap', async ({ page }) => {
    await page.goto('/');
    for (const id of ['home', 'me', 'journey', 'skills', 'projects']) {
      const tab = page.locator(`.nav > a[href="#${id}"]`);
      await expect(tab, id).toBeVisible();
      const box = (await tab.boundingBox())!;
      expect(box.height, id).toBeGreaterThanOrEqual(38);
    }
    await expect(navMore(page)).toBeVisible();
    await expect(page.locator('.nav a[href="#reads"]')).toBeHidden();
  });

  test('More opens Reads and Contact, and closes again', async ({ page }) => {
    await page.goto('/');
    await navMore(page).click();
    await expect(navMore(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.nav a[href="#reads"]')).toBeVisible();
    await expect(page.locator('.nav a[href="#contact"]')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.locator('.nav a[href="#reads"]')).toBeHidden();
    await expect(navMore(page)).toHaveAttribute('aria-expanded', 'false');
  });

  test('a section behind More is marked on the button that holds it', async ({ page }) => {
    await page.goto('/');
    await navMore(page).click();
    await page.locator('.nav a[href="#reads"]').click();
    await expect(navMore(page)).toHaveAttribute('aria-current', 'true');
    await expect(
      page.locator('.nav a[href="#reads"]'),
      'the panel stays open over the page',
    ).toBeHidden();
  });

  test('every tab still reaches its own section', async ({ page }) => {
    await page.goto('/');
    for (const id of ['me', 'journey', 'skills', 'projects', 'reads', 'contact']) {
      await navClick(page, `#${id}`);
      await expect(page.locator(`#${id} h2`).first(), id).toBeInViewport();
    }
  });
});

/* The bar on a phone is one row and nothing else: the logo is gone and the
   two utilities have moved in behind More. These check the shape the move
   leaves behind, and that nothing was lost on the way. */
test.describe('the phone bar carries its utilities behind More', () => {
  test.use({ viewport: { width: 393, height: 700 } });

  test('the bar is a single row of tabs, with no logo and no utility strip', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.bar .mark')).toBeHidden();
    const bar = await page.locator('.bar').boundingBox();
    expect(bar?.height).toBe(56);
    // every tab on one line: they all share a top edge
    const tops = await page
      .locator('#nav > a, #navMore')
      .evaluateAll((els) => [
        ...new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))),
      ]);
    expect(tops).toHaveLength(1);
    await expect(page.locator('#nav > a')).toHaveCount(5);
  });

  test('More holds Reads, Contact, the theme switch and the CV', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#theme')).toBeHidden();
    await navMore(page).click();
    for (const name of ['Reads', 'Contact', 'Theme', 'CV']) {
      await expect(page.locator('#navExtra').getByText(name, { exact: true })).toBeVisible();
    }
    // the panel is a list, so every row is big enough to tap
    const heights = await page
      .locator('#navExtra a, #navExtra button')
      .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(42);
  });

  test('the CV in the panel is still the PDF, and there is only one of it', async ({ page }) => {
    await page.goto('/');
    await navMore(page).click();
    const cv = page.locator('.bar a[href$="Emanuela-Telescu-CV.pdf"]');
    await expect(cv).toHaveCount(1);
    await expect(cv).toHaveAttribute('download', /\.pdf$/);
  });

  /* Every row in the panel closes it, the theme switch included. The switch
     used to be the exception - it changes the page you are already looking
     at rather than taking you somewhere, so leaving the panel up was meant
     to let you see the change. It read as the panel having failed to close,
     and the part of the page it is there to show you is the part the open
     panel covers. */
  test('the theme switch works inside the panel and closes it', async ({ page }) => {
    await page.goto('/');
    await navMore(page).click();
    await expect(page.locator('#navExtra')).toBeVisible();

    const before = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.locator('#theme').click();
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).not.toBe(before);
    await expect(page.locator('#navExtra')).toBeHidden();

    // and it is still the switch, not a one-way trip: open again and go back
    await navMore(page).click();
    await page.locator('#theme').click();
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(before);
    await expect(page.locator('#navExtra')).toBeHidden();
  });

  /* The bar is opaque. --bar is rgba(...,.86) and was written for a bar that
     carried a backdrop-filter, which smeared what came through into a wash;
     with the filter gone that sixth of the page came through sharp, and the
     article headlines were readable straight across the bar. */
  test('nothing shows through the bar', async ({ page }) => {
    await page.goto('/');
    const alpha = await page.locator('.bar').evaluate((e) => {
      const bg = getComputedStyle(e).backgroundColor;
      const m = bg.match(/rgba?\(([^)]+)\)/);
      const parts = m![1].split(',').map((n) => parseFloat(n));
      return parts.length > 3 ? parts[3] : 1;
    });
    expect(alpha).toBe(1);
  });

  /* A button centres its text, and one chip is long enough for that to show:
     the Android one takes a row of its own, wraps onto two lines, and those
     were centred while its colour dot stayed at the far left. */
  test('the skill chips read from the left, next to their dot', async ({ page }) => {
    await page.goto('/#skills');
    const chip = page.locator('.sk-list button').first();
    await expect(chip).toBeVisible();
    expect(await chip.evaluate((e) => getComputedStyle(e).textAlign)).toBe('left');
  });

  /* A sticky element that carries a backdrop-filter can be dropped from the
     paint for the whole of a scroll: tapping a tab made the menu vanish until
     the page came to rest, while its geometry said it was still at top:0 the
     entire time. Putting the filter on a child was not enough - it held on one
     machine and not on another. There is no filter anywhere in the bar now,
     and that is what this holds to: the bar is painted by its background
     alone, which does not depend on the graphics path underneath it. */
  test('the bar is fixed, and nothing in it carries a backdrop filter', async ({ page }) => {
    await page.goto('/');
    const bar = page.locator('.bar');
    /* fixed and not sticky: a sticky bar is laid out in the flow and its
       offset is recomputed as the page moves, which on a phone does not
       always keep up with the scroll, and it is pinned vertically only, so
       any sideways pan slides it off the screen. */
    expect(await bar.evaluate((e) => getComputedStyle(e).position)).toBe('fixed');
    // out of the flow, so body owes the document the height the bar took
    const [barH, padTop] = await page.evaluate(() => [
      document.querySelector('.bar')!.getBoundingClientRect().height,
      parseFloat(getComputedStyle(document.body).paddingTop),
    ]);
    expect(Math.round(padTop)).toBe(Math.round(barH));
    const filters = await bar.evaluate((e) => {
      const of = (el: Element, pseudo?: string) => getComputedStyle(el, pseudo).backdropFilter;
      return [
        of(e),
        of(e, '::before'),
        of(e, '::after'),
        ...[...e.querySelectorAll('*')].map((k) => of(k)),
      ];
    });
    expect(filters.filter((f) => f && f !== 'none')).toEqual([]);
    // and it is still a visible bar, not a transparent one
    expect(await bar.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe(
      'rgba(0, 0, 0, 0)',
    );
  });

  /* The footer is the one bar that is not pinned on a phone: two fixed strips
     would leave the screen to the content between them. */
  test('the footer is not pinned, so only the top bar holds its place', async ({ page }) => {
    await page.goto('/');
    expect(await page.locator('.foot').evaluate((e) => getComputedStyle(e).position)).not.toBe(
      'fixed',
    );
  });
});

test.describe('the bar without javascript', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 390, height: 660 } });

  test('every link and both utilities are still in the bar, and More is not', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.nav a[href="#reads"]')).toBeVisible();
    await expect(page.locator('.nav a[href="#contact"]')).toBeVisible();
    await expect(navMore(page)).toBeHidden();
    /* The script is what moves these two into the panel and hides the logo.
       With no script to run, they stay where the markup put them, so nothing
       a visitor needs is behind a button that never appears. */
    await expect(page.locator('#theme')).toBeVisible();
    await expect(page.locator('.bar a[href$="Emanuela-Telescu-CV.pdf"]')).toBeVisible();
    await expect(page.locator('.bar .mark')).toBeVisible();
  });
});
