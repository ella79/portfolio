import { test, expect } from '@playwright/test';

import { barTool, canHover, fillContactForm, navClick, onAPhone } from '../utils';

test.describe('home page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  /* The sections alternate between the page's own colour and a tint, and the
     whole point of alternating is that two touching sections never land on
     the same one. Reads used to be exempt: it carried a near-black palette
     of its own and kept it in the light theme, so a light page had one
     almost-black stripe across it. Taking that off is not enough on its own
     - tint Reads and it merges into Projects above, leave it bare and it
     merges into Contact below - so the band moved to Contact. This walks the
     five in order, in both themes, and is what says the step is still there
     at every seam. */
  test('no two touching sections share a background, in either theme', async ({ page }) => {
    for (const theme of ['light', 'dark'] as const) {
      await page.evaluate((t) => localStorage.setItem('theme', t), theme);
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

      const tones = await page.evaluate(() =>
        ['journey', 'skills', 'projects', 'reads', 'contact'].map((id) => {
          const el = document.getElementById(id)!;
          const own = getComputedStyle(el).backgroundColor;
          // a bare section shows the page through it
          const seen =
            own === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.body).backgroundColor : own;
          return { id, seen };
        }),
      );

      for (let i = 1; i < tones.length; i++) {
        expect(
          tones[i].seen,
          `${theme}: ${tones[i - 1].id} and ${tones[i].id} are both ${tones[i].seen}`,
        ).not.toBe(tones[i - 1].seen);
      }
      // and Reads is no longer a black stripe in a light page
      if (theme === 'light') {
        const reads = tones.find((t) => t.id === 'reads')!.seen;
        const [r, g, b] = reads.match(/\d+/g)!.map(Number);
        expect((r + g + b) / 3, 'Reads follows the light theme').toBeGreaterThan(200);
      }
    }
  });

  test('renders without javascript errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      // Web fonts come from a third party. A network hiccup fetching them is not
      // a defect in this page, and asserting on it would make the test flaky.
      const isThirdPartyResource = message.text().includes('Failed to load resource');
      if (message.type() === 'error' && !isThirdPartyResource) errors.push(message.text());
    });

    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Emanuela Telescu' })).toBeVisible();
    // the name is animated letter by letter, and the space between the two words has to survive that
    await expect(page.locator('#name')).toHaveText('Emanuela Telescu');
    await expect(page.locator('#headline')).toContainText('Senior QA Automation Engineer');
    await expect(page.locator('.avatar img').first()).toBeVisible();
    /* The logo is in the bar on a wide screen. A phone drops it: it only ever
       led home, Home is the first tab, and the width it took is width the
       five tabs need. */
    await expect(page.locator('.bar .mark')).toBeVisible({ visible: !onAPhone(page) });
    expect(errors).toEqual([]);
  });

  test('the title is the one used on LinkedIn, never SDET', async ({ page }) => {
    await expect(page.locator('#headline')).toContainText(
      'AI-Augmented & Agentic Test Automation • Playwright MCP • TypeScript • Claude Code',
    );
    await expect(page.locator('main')).not.toContainText('SDET');
  });

  // The name is animated letter by letter. On an iPhone 6 it once broke as "Emanuel" / "a",
  // because every letter was a place the line could wrap. A line may only break between words.
  for (const width of [375, 320]) {
    test(`the name never breaks inside a word on a ${width}px phone`, async ({ page }) => {
      await page.setViewportSize({ width, height: 667 });
      await page.reload();
      await page.evaluate(() => document.fonts.ready);

      // read the letters in order and group them by the words of the name, whatever the markup.
      // offsetTop is the layout position: the letters rise in on load, and a transform must not count as a new line.
      const linesPerWord = await page.locator('#name').evaluate((name) => {
        const letters = [...name.querySelectorAll<HTMLElement>('.ch')];
        const words = (name.getAttribute('aria-label') ?? '').split(/\s+/);
        let at = 0;
        return words.map((word) => {
          const tops = letters.slice(at, (at += word.length)).map((letter) => letter.offsetTop);
          return new Set(tops).size;
        });
      });
      expect(linesPerWord).toEqual([1, 1]);
    });
  }

  test('in page navigation reaches every section', async ({ page }) => {
    for (const section of ['me', 'journey', 'skills', 'projects', 'reads', 'contact']) {
      await navClick(page, `#${section}`);
      await expect(page.locator(`#${section} h2`).first()).toBeInViewport();
    }
  });

  test('a nav click stops on its own section, never past it', async ({ page }) => {
    // start at the bottom, where the last section reaches for the end of the page
    await navClick(page, '#contact');

    for (const id of ['projects', 'me', 'journey', 'skills', 'contact']) {
      await navClick(page, `#${id}`);
      await expect
        .poll(() =>
          page.evaluate((section) => {
            const heading = document.querySelector(`#${section} h2`);
            const header = document.getElementById('bar');
            if (!heading || !header) return false;
            const box = heading.getBoundingClientRect();
            // clear of the sticky header, and inside the screen
            return box.top >= header.offsetHeight - 2 && box.bottom <= window.innerHeight;
          }, id),
        )
        .toBe(true);
    }
  });

  test('Home brings the page back to the very top', async ({ page }) => {
    await navClick(page, '#me');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
    await navClick(page, '#home');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5);
  });

  test('the journey expands to the earlier roles', async ({ page }) => {
    await page.locator('#timeline').scrollIntoViewIfNeeded();

    // reading the expected counts from the markup rather than hardcoding them,
    // so moving a role behind the expand button cannot turn the suite red on its own
    const total = await page.locator('.job').count();
    const collapsed = await page.locator('.job:not(.extra)').count();
    expect(collapsed).toBeLessThan(total);

    await expect(page.locator('.job:visible')).toHaveCount(collapsed);
    await page.getByRole('button', { name: /show earlier roles/i }).click();
    await expect(page.locator('.job:visible')).toHaveCount(total);
  });

  test('a role shows its details only when it is opened', async ({ page }) => {
    const head = page.locator('.job-head').first();
    await head.scrollIntoViewIfNeeded();
    await expect(head).toHaveAttribute('aria-expanded', 'false');
    await head.click();
    await expect(head).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#job-0')).toContainText('Owned test automation');
  });

  test('the journey carries no impact percentages', async ({ page }) => {
    await expect(page.locator('#journey')).not.toContainText('%');
  });

  test('every skill on the radar says where it was used', async ({ page }) => {
    await page.locator('#skills').scrollIntoViewIfNeeded();
    const nodes = page.locator('.rl');
    expect(await nodes.count()).toBeGreaterThan(20);

    // on narrow screens the radar shows dots only and the same skills are listed underneath
    const wide = await page.evaluate(
      () => !document.getElementById('radar')!.classList.contains('dots'),
    );
    const pick = wide ? nodes.nth(4) : page.locator('#skList button').nth(4);
    const name = (await pick.textContent())!.trim();
    await pick.click();

    await expect(page.locator('#skDetail h3')).toHaveText(name);
    expect(await page.locator('#skDetail .where li').count()).toBeGreaterThan(0);
  });

  test('the radar labels never overlap', async ({ page }) => {
    await page.locator('#skills').scrollIntoViewIfNeeded();
    const overlaps = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll('.rl')].map((node) =>
        node.getBoundingClientRect(),
      );
      let count = 0;
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i],
            b = boxes[j];
          if (
            a.left < b.right - 1 &&
            a.right > b.left + 1 &&
            a.top < b.bottom - 1 &&
            a.bottom > b.top + 1
          )
            count++;
        }
      return count;
    });
    expect(overlaps).toBe(0);
  });

  // The hero's cue sat half under the fixed footer, which took the pointer as
  // well as the view: the link was visible, half of it, and answered nothing.
  // Both halves of that are worth holding: the pointer has to reach it, and
  // reaching it has to show.
  test('the hero cue is reachable and answers the pointer', async ({ page }) => {
    const cue = page.locator('.cue');
    await expect(cue).toBeVisible();

    const reached = await cue.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(
        Math.round(r.x + r.width / 2),
        Math.round(r.y + r.height / 2),
      );
      return !!hit?.closest('.cue');
    });
    expect(reached, 'the pointer lands on the cue, not on the footer over it').toBe(true);

    const colour = () => cue.evaluate((el) => getComputedStyle(el).color);
    const rest = await colour();
    await cue.hover();
    // the colour is what is under test, and it arrives through a transition:
    // there is no state to wait on, only paint
    // eslint-disable-next-line playwright/no-wait-for-timeout
    await page.waitForTimeout(400);
    if (await canHover(page)) expect(await colour()).not.toBe(rest);
    // on a finger, the same gesture must leave no state behind
    else expect(await colour()).toBe(rest);
  });

  // A wide but short window is where this went wrong, so it is the one the
  // test insists on: at 600px tall the whole hero has to fit above the bar.
  test('the hero clears the fixed footer on a short window', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.reload();
    // the short window is applied by a media query, so what is measured below
    // is the layout after it has settled rather than any page state
    // eslint-disable-next-line playwright/no-wait-for-timeout
    await page.waitForTimeout(600);

    const clearance = await page.evaluate(() => {
      const cue = document.querySelector('.cue')!.getBoundingClientRect();
      const foot = document.querySelector('.foot')!;
      if (getComputedStyle(foot).position !== 'fixed') return null;
      return Math.round(foot.getBoundingClientRect().top - cue.bottom);
    });

    if (clearance === null) return; // the footer only pins itself from 768px up
    expect(clearance, 'px between the cue and the top of the footer').toBeGreaterThanOrEqual(0);
  });

  // The four group cards beside the radar had no hover state at all, so
  // pointing at them read as the section being a picture rather than a
  // control. Colour, not only the lift, because a lift alone is invisible to
  // anyone who asked for reduced motion.
  test('the legend cards answer the pointer', async ({ page }) => {
    await page.locator('#skills').scrollIntoViewIfNeeded();
    const card = page.locator('#legend button').first();
    const paint = () =>
      card.evaluate((el) => {
        const s = getComputedStyle(el);
        return `${s.color} ${s.borderTopColor}`;
      });

    const rest = await paint();
    await card.hover();
    // as above: the lift is a transition, and paint is the only thing to wait on
    // eslint-disable-next-line playwright/no-wait-for-timeout
    await page.waitForTimeout(400);
    if (await canHover(page)) expect(await paint()).not.toBe(rest);
    else expect(await paint()).toBe(rest);
  });

  test('a legend group dims every skill outside it', async ({ page }) => {
    await page.locator('#skills').scrollIntoViewIfNeeded();
    await page.locator('#legend button[data-g="ai"]').click();
    await expect(page.locator('#legend button[data-g="ai"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const total = await page.locator('.rl').count();
    const dimmed = await page.locator('.rl.off').count();
    expect(dimmed).toBeGreaterThan(0);
    expect(dimmed).toBeLessThan(total);
  });

  test('the Reads carousel lists the articles, newest first, each linking to LinkedIn', async ({
    page,
  }) => {
    await page.locator('#reads').scrollIntoViewIfNeeded();
    const cards = page.locator('#readTrack .art');
    await expect(cards).toHaveCount(9);
    // newest first
    await expect(cards.first()).toHaveAttribute('href', /linkedin\.com\//);
    await expect(cards.first().locator('img')).toHaveAttribute(
      'src',
      'assets/img/post-agents-broke-out.jpg?v=2026111901',
    );
    // every card points at LinkedIn
    for (const href of await cards.evaluateAll((els) => els.map((e) => e.getAttribute('href')))) {
      expect(href).toMatch(/linkedin\.com\//);
    }
    await expect(page.locator('#prevRead')).toBeDisabled();
    // "View all" activates once there are more than two articles
    const viewAll = page.getByRole('link', { name: 'View all articles' });
    await expect(viewAll).not.toHaveAttribute('aria-disabled', 'true');
    await expect(viewAll).toHaveAttribute('href', /linkedin\.com\//);
  });

  test('the contact form rejects an empty submission', async ({ page }) => {
    await page.locator('#contact').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.locator('#contactForm .f.bad')).toHaveCount(4);
  });

  test('the contact form accepts a complete submission', async ({ page }) => {
    await fillContactForm(page);
    await expect(page.locator('#contactForm .f.bad')).toHaveCount(0);
  });

  test('a valid submission posts to Formspree and confirms it was sent', async ({ page }) => {
    let request: import('@playwright/test').Request | null = null;
    await page.route('https://formspree.io/f/**', async (route) => {
      request = route.request();
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    });

    await fillContactForm(page);

    // the honeypot field ships empty and out of tab order -- a filled-in one is a bot's doing
    await expect(page.locator('input[name="_gotcha"]')).toBeHidden();
    await expect(page.locator('input[name="_gotcha"]')).toHaveValue('');

    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(
      page.getByText('Thanks, your message is on its way. I usually reply within a day.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send message' })).toBeEnabled();

    expect(request).not.toBeNull();
    expect(request!.method()).toBe('POST');
    // fetch() sends the FormData body as multipart, not urlencoded, so this checks
    // for each field's value inside its part rather than parsing it as a query string.
    const body = request!.postData() ?? '';
    expect(body).toMatch(/name="name"[\s\S]*?Ana Popescu/);
    expect(body).toMatch(/name="email"[\s\S]*?ana@example\.com/);
    expect(body).toMatch(/name="subject"[\s\S]*?Collaboration/);
    expect(body).toMatch(/name="_gotcha"[\s\S]*?----/);
  });

  test('a failed submission tells the visitor to email directly instead', async ({ page }) => {
    await page.route('https://formspree.io/f/**', (route) => route.fulfill({ status: 500 }));

    await fillContactForm(page);
    await page.getByRole('button', { name: 'Send message' }).click();

    await expect(
      page.getByText(
        'The message did not send. Please email me directly at emanuela.telescu@yahoo.com.',
      ),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send message' })).toBeEnabled();
  });

  test('the CV button hands over the PDF rather than opening a page', async ({ page }) => {
    const button = page.locator('.bar .cv-btn');
    await expect(button).toHaveAttribute('href', /assets\/cv\/Emanuela-Telescu-CV\.pdf$/);
    await expect(button).toHaveAttribute('download', /\.pdf$/);

    const pdf = await page.request.get('/assets/cv/Emanuela-Telescu-CV.pdf');
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()['content-type']).toContain('pdf');
  });

  test('a reload opens the page at the top, not where the last visit ended', async ({ page }) => {
    await page.evaluate(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }),
    );
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);

    await page.reload({ waitUntil: 'load' });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(50);
    await expect(page.locator('.nav a[href="#contact"]')).not.toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  test('the direct contact details are where they should be', async ({ page }) => {
    await page.locator('#contact').scrollIntoViewIfNeeded();
    await expect(page.locator('#mail')).toHaveText('emanuela.telescu@yahoo.com');
    await expect(page.locator('#contact a[href*="linkedin.com/in/emanuelatelescu"]')).toBeVisible();
    await expect(page.locator('#contact a[href="https://github.com/ella79"]')).toBeVisible();
  });

  test('the theme switch flips the theme and remembers it', async ({ page }) => {
    const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
    const before = await theme();
    await (await barTool(page, '#theme')).click();
    const after = await theme();
    expect(after).not.toBe(before);

    await page.reload();
    expect(await theme()).toBe(after);
  });

  test('the footer links to the legal pages and carries the version', async ({ page }) => {
    await expect(page.locator('.foot a[href="privacy.html"]')).toBeVisible();
    await expect(page.locator('.foot a[href="terms.html"]')).toBeVisible();
    await expect(page.locator('.foot .ver')).toHaveText(/^v\d+\.\d+\.\d+$/);
  });
});
