import { test, expect, type Page } from '@playwright/test';

/* On a phone Reads and Contact live behind the bar's More button; on a wide
   screen they sit in the row itself. Open the panel only when the link the
   test wants is not already on show, so one test reads both ways round. */
/* On a phone the theme switch and the CV button live behind the bar's More
   button, next to Reads and Contact; on a wide screen they are in the bar
   itself. Open the panel only when what the test wants is not already on
   show, so one test reads both ways round. */
const barTool = async (page: Page, locator: string) => {
  const el = page.locator(locator);
  if (!(await el.isVisible())) await page.locator('#navMore').click();
  return el;
};

const onAPhone = (page: Page) => (page.viewportSize()?.width ?? 0) <= 640;

/* Hover states are gated on a pointer that can rest on a thing without
   pressing it, because a finger cannot: a touch browser fires hover on tap
   and then leaves it on, so a tapped card stayed lifted until something else
   was tapped. A test that hovers therefore asks the page first. */
const canHover = (page: Page) =>
  page.evaluate(() => matchMedia('(hover:hover) and (pointer:fine)').matches);

const navClick = async (page: Page, hash: string) => {
  const link = page.locator(`.nav a[href="${hash}"]`);
  if (!(await link.isVisible())) await page.locator('#navMore').click();
  await link.click();
};

const fillContactForm = async (page: Page) => {
  await page.locator('#contact').scrollIntoViewIfNeeded();
  await page.fill('#name-f', 'Ana Popescu');
  await page.fill('#email-f', 'ana@example.com');
  await page.selectOption('#subject-f', 'Collaboration');
  await page.fill('#message-f', 'We are hiring a senior QA automation engineer for a remote role.');
};

test.describe('home page', () => {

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
          const seen = own === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.body).backgroundColor : own;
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
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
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
    const wide = await page.evaluate(() => !document.getElementById('radar')!.classList.contains('dots'));
    const pick = wide ? nodes.nth(4) : page.locator('#skList button').nth(4);
    const name = (await pick.textContent())!.trim();
    await pick.click();

    await expect(page.locator('#skDetail h3')).toHaveText(name);
    expect(await page.locator('#skDetail .where li').count()).toBeGreaterThan(0);
  });

  test('the radar labels never overlap', async ({ page }) => {
    await page.locator('#skills').scrollIntoViewIfNeeded();
    const overlaps = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll('.rl')].map((node) => node.getBoundingClientRect());
      let count = 0;
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) count++;
        }
      return count;
    });
    expect(overlaps).toBe(0);
  });

  // The names in the left half read outwards from their dot, and the longest
  // of them ran past the radar's own edge, where overflow:clip took the rest:
  // "Mountebank", "BrowserStack" and "Test strategy" each lost their first
  // letters. Every label now stays inside the square the radar is drawn in.
  test('no radar label is cut off at the radar edge', async ({ page }) => {
    await page.locator('#skills').scrollIntoViewIfNeeded();
    const outside = await page.evaluate(() => {
      const radar = document.getElementById('radar')!;
      const box = radar.getBoundingClientRect();
      return [...radar.querySelectorAll('.rl')]
        .filter((node) => {
          const r = node.getBoundingClientRect();
          return (
            r.left < box.left - 1 || r.right > box.right + 1 ||
            r.top < box.top - 1 || r.bottom > box.bottom + 1
          );
        })
        .map((node) => node.getAttribute('aria-label'));
    });
    expect(outside, 'these labels run past the radar and are clipped').toEqual([]);
  });

  // A name whose "(tools)" part is a list of its own is shortened on the
  // radar, so the panel beside it has to carry the whole of it.
  test('a skill named after its tools is spelled out in the panel', async ({ page }) => {
    await page.locator('#skills').scrollIntoViewIfNeeded();
    const wide = await page.evaluate(() => !document.getElementById('radar')!.classList.contains('dots'));
    const pick = wide
      ? page.locator('.rl[aria-label^="Mobile: iOS"]')
      : page.locator('#skList button', { hasText: 'Mobile: iOS' });
    await pick.click();
    await expect(page.locator('#skDetail h3')).toContainText('HockeyApp');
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
    await page.waitForTimeout(600);

    const clearance = await page.evaluate(() => {
      const cue = document.querySelector('.cue')!.getBoundingClientRect();
      const foot = document.querySelector('.foot')!;
      if (getComputedStyle(foot).position !== 'fixed') return null;
      return Math.round(foot.getBoundingClientRect().top - cue.bottom);
    });

    if (clearance === null) return;        // the footer only pins itself from 768px up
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
    await page.waitForTimeout(400);
    if (await canHover(page)) expect(await paint()).not.toBe(rest);
    else expect(await paint()).toBe(rest);
  });

  test('a legend group dims every skill outside it', async ({ page }) => {
    await page.locator('#skills').scrollIntoViewIfNeeded();
    await page.locator('#legend button[data-g="ai"]').click();
    await expect(page.locator('#legend button[data-g="ai"]')).toHaveAttribute('aria-pressed', 'true');
    const total = await page.locator('.rl').count();
    const dimmed = await page.locator('.rl.off').count();
    expect(dimmed).toBeGreaterThan(0);
    expect(dimmed).toBeLessThan(total);
  });

  test('the Reads carousel lists the articles, newest first, each linking to LinkedIn', async ({ page }) => {
    await page.locator('#reads').scrollIntoViewIfNeeded();
    const cards = page.locator('#readTrack .art');
    await expect(cards).toHaveCount(9);
    // newest first
    await expect(cards.first()).toHaveAttribute('href', /linkedin\.com\//);
    await expect(cards.first().locator('img')).toHaveAttribute('src', 'assets/img/post-agents-broke-out.jpg?v=2026111901');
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
    await expect(page.getByText('Thanks, your message is on its way. I usually reply within a day.')).toBeVisible();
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

    await expect(page.getByText('The message did not send. Please email me directly at emanuela.telescu@yahoo.com.')).toBeVisible();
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
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);

    await page.reload({ waitUntil: 'load' });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(50);
    await expect(page.locator('.nav a[href="#contact"]')).not.toHaveAttribute('aria-current', 'true');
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

test.describe('legal pages', () => {
  for (const [path, title] of [['/privacy.html', 'Privacy Policy'], ['/terms.html', 'Terms of Use']]) {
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
  for (const [old, now] of [['about', 'me'], ['approach', 'me'], ['experience', 'journey'], ['work', 'projects']]) {
    test(`the old #${old} anchor still reaches #${now}`, async ({ page }) => {
      await page.goto(`/index.html#${old}`);
      await expect(page).toHaveURL(new RegExp(`#${now}$`));
      await expect(page.locator(`#${now} h2`).first()).toBeInViewport();
    });
  }
});

test.describe('projects', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.locator('#projects').scrollIntoViewIfNeeded();
  });

  test('every project carries its repository', async ({ page }) => {
    await expect(page.locator('#projects .proj a[href="https://github.com/ella79/agentic-playwright-suite"]')).toBeVisible();
    await expect(page.locator('#projects .card a[href="https://github.com/ella79/portfolio"]')).toBeVisible();
  });

  // Deployment links are the first thing someone opens from a repository, so
  // the card carries them rather than making a visitor find them on GitHub.
  test('the suite card links what CI publishes', async ({ page }) => {
    const card = page.locator('#projects .proj');
    for (const path of ['', 'metrics/', 'playwright-report/']) {
      await expect(card.locator(`a[href="https://ella79.github.io/agentic-playwright-suite/${path}"]`)).toBeVisible();
    }
  });

  // It used to land on the top of the runner page, with the runner itself two
  // screens down, which read as the page having scrolled rather than as the
  // button having taken the visitor anywhere.
  test('the suite card opens the runner on the runner itself', async ({ page }) => {
    await page.getByRole('link', { name: /run the qa suites/i }).click();

    await expect(page).toHaveURL(/qa-suite\.html#run$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agentic Playwright Suite');
    await expect(page.locator('#run')).toBeInViewport();
  });
});

test.describe('qa suite runner', () => {
  // The page reads a report another repository publishes. Serving that report
  // from the test keeps this suite hermetic: what is under test is what the
  // page does with the numbers, not whether GitHub Pages answered today.
  const REPORT = 'https://ella79.github.io/agentic-playwright-suite';

  const result = (name: string, duration: number, status = 'passed', parameters: string[] = []) => ({
    name,
    status,
    parameters,
    time: { start: duration, stop: duration * 2, duration },
  });

  const passing = (name: string, duration: number) => result(name, duration);

  // the shape the suite publishes now: the engine is the branch, and the same
  // engine name is on every result underneath it, which is how the page tells
  // an engine apart from an area without reading tree position
  const engineBranch = (engine: string, project: string, status = 'passed') => ({
    name: engine,
    // Allure gives every branch an address, and the page uses it to open the
    // report on the branch a filtered replay just played.
    uid: `uid-${engine.toLowerCase()}`,
    children: [
      {
        name: 'Checkout',
        children: [
          {
            name: 'Checkout',
            children: [
              result('TC-17: order end to end', 15800, status, [project, engine]),
              result('TC-16: checkout guard', 4600, status, [project, engine]),
            ],
          },
        ],
      },
    ],
  });

  // The visual suite forks on area rather than on engine, so it has no engine
  // branch to read. Its engine is on every result all the same, which is what
  // gives it a chip of its own.
  const visualSuite = {
    name: 'Visual Regression',
    uid: 'uid-visual',
    children: [
      {
        name: 'Home',
        children: [
          {
            name: 'Visual regression - home',
            children: [
              result('VR-01: site header', 4045, 'passed', ['visual-regression', 'Chromium']),
              result('VR-02: featured grid', 3788, 'passed', ['visual-regression', 'Chromium']),
            ],
          },
        ],
      },
    ],
  };

  const twoEngineTree = {
    name: 'suites',
    children: [
      {
        name: 'Functional E2E',
        uid: 'uid-functional',
        children: [engineBranch('Chromium', 'e2e-playwright'), engineBranch('WebKit', 'webkit')],
      },
    ],
  };

  // Both shapes at once: a suite that forks on engine beside one that does not.
  // This is the report as it is actually published, and the only shape in which
  // a filter can get the two suites confused.
  const bothShapesTree = {
    name: 'suites',
    children: [twoEngineTree.children[0], visualSuite],
  };

  // The same run, published the way the suite labels it now: the engine is in
  // the parent suite name, because Allure's own Overview reads only that level
  // and was drawing both engines as one bar. Every suite carries its engine
  // there, the single engine one included. The page folds them back under one
  // parent, so everything below has to behave identically.
  const parentEngineTree = {
    name: 'suites',
    children: [
      { name: 'Functional E2E · Chromium', uid: 'uid-chromium', children: engineBranch('Chromium', 'e2e-playwright').children },
      { name: 'Functional E2E · WebKit', uid: 'uid-webkit', children: engineBranch('WebKit', 'webkit').children },
      { ...visualSuite, name: 'Visual Regression · Chromium' },
    ],
  };

  // the shape that made the chips unreadable: one engine green, the other red.
  // Both ran; only one of them held.
  const splitEngineTree = {
    name: 'suites',
    children: [
      {
        name: 'Functional E2E',
        uid: 'uid-functional',
        children: [
          engineBranch('Chromium', 'e2e-playwright', 'failed'),
          engineBranch('WebKit', 'webkit'),
        ],
      },
    ],
  };


  // The published report is green almost all of the time, so the code that
  // renders a run which is not green would otherwise never be executed, here or
  // in a browser, until the day it matters. These reports are served by the
  // test and reach nothing outside it.
  const reportWithFailures = async (page: Page) => {
    await page.route(`${REPORT}/widgets/summary.json`, (route) =>
      route.fulfill({
        json: {
          statistic: { failed: 1, broken: 1, skipped: 0, passed: 2, unknown: 0, total: 4 },
          time: { start: 1, stop: 63256, duration: 63255 },
        },
      }),
    );
    await page.route(`${REPORT}/data/suites.json`, (route) =>
      route.fulfill({
        json: {
          name: 'suites',
          children: [
            {
              name: 'Functional E2E',
              children: [
                {
                  name: 'Checkout',
                  children: [
                    {
                      name: 'Checkout',
                      children: [
                        result('TC-17: a signed-in user can complete an order', 15800, 'broken'),
                        result('TC-16: an anonymous visitor cannot reach checkout', 4600, 'failed'),
                      ],
                    },
                  ],
                },
              ],
            },
            {
              name: 'Visual Regression',
              children: [
                {
                  name: 'Home',
                  children: [
                    {
                      name: 'Visual regression - home',
                      children: [passing('VR-01: site header', 4045), passing('VR-02: featured grid', 3788)],
                    },
                  ],
                },
              ],
            },
          ],
        },
      }),
    );
  };

  test.beforeEach(async ({ page }) => {
    await page.route(`${REPORT}/widgets/summary.json`, (route) =>
      route.fulfill({
        json: {
          statistic: { failed: 0, broken: 0, skipped: 0, passed: 4, unknown: 0, total: 4 },
          time: { start: 1, stop: 63256, duration: 63255 },
        },
      }),
    );
    await page.route(`${REPORT}/data/suites.json`, (route) =>
      route.fulfill({
        json: {
          name: 'suites',
          children: [
            {
              name: 'Functional E2E',
              children: [
                {
                  name: 'Authentication',
                  children: [
                    {
                      name: 'Authentication',
                      children: [
                        passing('TC-01: a new visitor can register', 7563),
                        passing('TC-02: a registered user can sign in', 10375),
                      ],
                    },
                  ],
                },
              ],
            },
            {
              name: 'Visual Regression',
              children: [
                {
                  name: 'Home',
                  children: [
                    {
                      name: 'Visual regression - home',
                      children: [
                        passing('VR-01: site header for an anonymous visitor', 4045),
                        passing('VR-02: featured products grid', 3788),
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      }),
    );
    await page.route(`${REPORT}/widgets/environment.json`, (route) =>
      route.fulfill({
        json: [
          { name: 'Base URL', values: ['https://automationexercise.com'] },
          { name: 'Browser', values: ['Chromium'] },
        ],
      }),
    );
    await page.route(`${REPORT}/widgets/history-trend.json`, (route) =>
      route.fulfill({
        json: [
          { buildOrder: 9, data: { failed: 0, broken: 0, passed: 4, total: 4 } },
          { buildOrder: 8, data: { failed: 1, broken: 0, passed: 3, total: 4 } },
        ],
      }),
    );
    // The three below were not served here, so they left for the real GitHub
    // Pages on every one of these tests. The page retries a document once after
    // a second and a half before giving up on it, which on a slow runner pushed
    // the moment the suite column is rendered past the first click against it,
    // and "a suite opens on the areas it covers" failed on a race rather than
    // on anything it was testing. The suite says it is hermetic; now it is.
    await page.route(`${REPORT}/widgets/executors.json`, (route) =>
      route.fulfill({
        json: [{ buildName: 'CI #124', buildUrl: 'https://github.com/ella79/agentic-playwright-suite/actions/runs/1' }],
      }),
    );
    // one entry per published run, which is what makes the chart measure the
    // runs by wall time rather than by the tests they carried
    await page.route(`${REPORT}/widgets/duration-trend.json`, (route) =>
      route.fulfill({ json: [{ data: { duration: 63255 } }, { data: { duration: 58120 } }] }),
    );
    await page.route(`${REPORT}/widgets/retry-trend.json`, (route) =>
      route.fulfill({ json: [{ data: { retry: 0 } }] }),
    );
    await page.route(`${REPORT}/`, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<h1>Allure report</h1>' }),
    );

    await page.goto('/qa-suite.html');
  });

  // The page depends on another repository's build output. Saying so, and
  // linking the contract that pins it, is part of the point: a reader should
  // not have to open the repository to learn how the dependency is held.
  test('the page names the contract it reads the report under', async ({ page }) => {
    await expect(
      page.locator(
        'a[href="https://github.com/ella79/portfolio/blob/main/contract/allure-report.contract.json"]',
      ),
    ).toBeVisible();
  });

  // #run is what the home page's "Run the QA suites" links to, so arriving on
  // it runs: the visitor lands on the runner and the replay has already begun.
  // Pressing a button named run and having to press a second one just like it
  // was the whole of the complaint this replaced.
  test('opening the page on #run starts the run', async ({ page }) => {
    await page.goto('/qa-suite.html#run');

    await expect(page.locator('#run')).toBeInViewport();
    await expect(page.locator('#runSuites .run-label')).toHaveText(/running/i);
    await expect(page.getByRole('button', { name: /run again/i })).toBeEnabled({ timeout: 60_000 });
  });

  // and only then: a visitor who opens the page itself is not run at.
  test('opening the page without #run starts nothing', async ({ page }) => {
    await page.waitForTimeout(1500);
    await expect(page.locator('#runSuites .run-label')).toHaveText(/run the qa suites/i);
    await expect(page.locator('#consoleLog')).toContainText('Waiting for a run');
  });

  test('opening the page without #run leaves the runner waiting', async ({ page }) => {
    await expect(page.getByRole('button', { name: /run the qa suites/i })).toBeEnabled();
    await expect(page.locator('#consoleLog')).toContainText('Waiting for a run');
  });

  test('the published addresses are reachable without playing the replay', async ({ page }) => {
    const strip = page.locator('.published');
    await expect(strip).toBeVisible();

    for (const path of ['', 'functional/', 'visual/', 'playwright-report/', 'metrics/']) {
      await expect(strip.locator(`a[href="${REPORT}/${path}"]`)).toBeVisible();
    }
  });

  // The browsers used to be a report of their own and are now branches inside
  // the main one, so they are shown in the suite row that owns them. The band
  // that used to carry them is gone rather than left hidden: a page that can
  // never render a thing should not still describe it.
  test('a suite that ran on two browsers says so in its own row', async ({ page }) => {
    // Served WebKit first on purpose. Allure does not keep its top level in a
    // fixed order between runs, and the published report has come out both
    // ways round, so a tree already in the order asserted below would prove
    // nothing about it.
    const webkitFirst = {
      ...twoEngineTree,
      children: [{ ...twoEngineTree.children[0], children: [...twoEngineTree.children[0].children].reverse() }],
    };
    await page.route(`${REPORT}/data/suites.json`, (route) =>
      route.fulfill({ json: webkitFirst }),
    );
    await page.reload();

    const functional = page.locator('#suiteList .suite').first();

    // visible without expanding anything, because they filter the runner
    const chips = functional.locator('.cb-engines-chip');
    await expect(chips.first()).toBeVisible();
    await functional.locator('.suite-head').click();
    await expect(chips).toHaveCount(2);
    // Chromium first whatever order the report arrived in
    await expect(chips.nth(0)).toContainText('Chromium');
    await expect(chips.nth(0)).toContainText('2/2');
    await expect(chips.nth(1)).toContainText('WebKit');

    // an area is the sum of its runs on every browser, not the first one only:
    // two cases under Checkout, run on two browsers, is four
    const areas = functional.locator('.suite-groups li');
    await expect(areas.filter({ hasText: 'Checkout' })).toContainText('4 tests');

    // and the retired band is not in the page at all
    await expect(page.locator('#crossBrowser')).toHaveCount(0);
  });

  // Showing two browsers and then replaying both together leaves the obvious
  // question unanswered, so the chip is a filter rather than a label.
  //
  // A filter is a suite and a browser together, not a browser alone. While it
  // was a browser alone it was wrong in both directions: the visual cases record
  // Chromium too, so choosing Chromium under the functional suite replayed the
  // visual one as well, and the visual suite had no chip at all so it could
  // never be replayed on its own.
  //
  // Run against both shapes of the tree. The engine used to be a branch under
  // the suite and is now in the parent suite name, and the two repositories
  // deploy separately, so for a while the page will meet either. Steps rather
  // than two tests, so a failure still says which shape broke.
  test('a chip filters the replay to one suite on one browser', async ({ page }) => {
    for (const [shape, tree] of [
      ['the engine as a branch', bothShapesTree],
      ['the engine in the parent suite name', parentEngineTree],
    ] as const) {
      await test.step(shape, () => filterBehaviour(page, tree));
    }
  });

  const filterBehaviour = async (page: Page, tree: unknown) => {
    await page.route(`${REPORT}/data/suites.json`, (route) => route.fulfill({ json: tree }));
    await page.reload();

    const functional = page.locator('#suiteList .suite').first();
    const visual = page.locator('#suiteList .suite').nth(1);
    const webkit = functional.locator('.cb-engines-chip', { hasText: 'WebKit' });
    await expect(webkit).toBeVisible();

    await webkit.click();
    // the console names what it is about to replay, rather than always Chromium
    await expect(page.locator('#consoleBrowser')).toContainText('WebKit');
    await expect(webkit).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: /run Functional E2E on WebKit/i }).click();
    await expect(page.locator('#consoleLog')).toContainText('2 tests passed');
    await expect(page.locator('#consoleLog')).toContainText('on WebKit');
    // no Chromium, and no visual case that never ran on WebKit
    await expect(page.locator('#consoleLog')).not.toContainText('VR-01');

    /* The report follows the selection rather than opening at the top of a run
       the reader did not ask to see. The link carries that on every screen;
       the frame only exists to carry it where the report is embedded at all,
       which a phone is not. */
    await expect(page.locator('#reportLink')).toHaveAttribute('href', `${REPORT}/#suites/uid-webkit`);
    if (!onAPhone(page)) {
      await expect(page.locator('#allureFrame')).toHaveAttribute('src', `${REPORT}/#suites/uid-webkit`);
    }

    // A chip is inert while a replay is on, so the run has to be over before
    // the next one is pressed. The label says so: waiting on it is the only
    // thing that makes the press below land, whatever the replay's own pacing.
    const runner = page.getByRole('button', { name: /run again/i });
    await expect(runner).toBeEnabled();

    // the visual suite forks on area, so it has no engine branch. Its engine is
    // on every result all the same, which is what gives it a chip of its own.
    const chromium = visual.locator('.cb-engines-chip', { hasText: 'Chromium' });
    await expect(chromium).toContainText('2/2');
    await chromium.click();
    await expect(webkit).toHaveAttribute('aria-pressed', 'false');

    await page.getByRole('button', { name: /run Visual Regression/i }).click();
    await expect(page.locator('#consoleLog')).toContainText('VR-01: site header');
    await expect(page.locator('#consoleLog')).not.toContainText('TC-17');
    await expect(page.locator('#reportLink')).toHaveAttribute('href', `${REPORT}/#suites/uid-visual`);
    if (!onAPhone(page)) {
      await expect(page.locator('#allureFrame')).toHaveAttribute('src', `${REPORT}/#suites/uid-visual`);
    }

    // pressing it again gives the whole run back, once this replay has ended
    await expect(runner).toBeEnabled();
    await chromium.click();
    await expect(chromium).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('button', { name: /run the qa suites/i })).toBeEnabled();
    await expect(page.locator('#reportLink')).toHaveAttribute('href', `${REPORT}/#`);
    if (!onAPhone(page)) {
      await expect(page.locator('#allureFrame')).toHaveAttribute('src', `${REPORT}/#`);
    }
  };

  // A case that runs on two browsers is two results and one case. Showing only
  // the larger number would claim twice the coverage that exists.
  test('results and distinct cases are counted as different numbers', async ({ page }) => {
    await page.route(`${REPORT}/data/suites.json`, (route) =>
      route.fulfill({ json: twoEngineTree }),
    );
    await page.reload();

    await expect(page.locator('#statTests')).toHaveText('4');
    await expect(page.locator('#statCases')).toHaveText('2');
  });

  test('a run with failures is not rendered as a clean one', async ({ page }) => {
    await reportWithFailures(page);
    await page.reload();

    // the headline number, before anything is pressed
    await expect(page.locator('#statPassing')).toHaveText('50%');
    await expect(page.locator('#statPassing')).toHaveClass(/is-off/);

    // the suite that carries them is marked, the clean one is not
    const suites = page.locator('#suiteList .suite');
    await expect(suites.nth(0).locator('.suite-mark')).toHaveText('!');
    await expect(suites.nth(1).locator('.suite-mark')).toHaveText('✓');

    await page.getByRole('button', { name: /run the qa suites/i }).click();

    // failed and broken are different things and the console says which is which
    await expect(page.locator('#consoleLog')).toContainText('broken');
    await expect(page.locator('#consoleLog')).toContainText('2 tests passed, 1 failed, 1 broken');

    await expect(page.locator('#runnerResults')).toBeVisible();
    await expect(page.locator('.ring-v')).toHaveText('50%');
    await expect(page.locator('.ring-fill')).toHaveClass(/is-off/);

    // Hovering a chart used to repeat the number printed on it. Both the ring
    // and the bar segments name the suite and what it came out as, so a reader
    // can tell where the missing half went without opening the report.
    await expect(page.locator('.ring title')).toContainText('Functional E2E: 1 failed, 1 broken');
    await expect(page.locator('.ring title')).toContainText('Visual Regression: 2 passed');
    await expect(page.locator('#resultCards .result-card').first().locator('.bar .seg-failed')).toHaveAttribute(
      'title',
      /Functional E2E: 1 failed of 2/,
    );

    // and the trace, which is where the step that failed is recorded
    const callout = page.locator('#notClean');
    await expect(callout).toBeVisible();
    await expect(callout).toContainText('did not come back clean');
    await expect(callout.locator(`a[href="${REPORT}/playwright-report/"]`)).toBeVisible();
  });

  // A cross in a circle at the head of a row that also expands is read as a
  // close button, and this one said the same thing whether the row was open or
  // shut, so it looked like one that had stopped working. The mark is a verdict
  // and nothing else opens or closes with it.
  test('the suite mark is a verdict rather than a control', async ({ page }) => {
    await reportWithFailures(page);
    await page.reload();

    const failing = page.locator('#suiteList .suite').nth(0);
    const clean = page.locator('#suiteList .suite').nth(1);

    await expect(failing.locator('.suite-mark')).toHaveText('!');
    await expect(failing.locator('.suite-mark')).toHaveClass(/is-off/);
    await expect(failing.locator('.suite-mark')).toHaveAttribute('aria-label', /did not pass/);
    await expect(clean.locator('.suite-mark')).toHaveText('✓');
    await expect(clean.locator('.suite-mark')).not.toHaveClass(/is-off/);

    // opening the row is the chevron's job, and the verdict does not move for it
    await failing.locator('.suite-head').click();
    await expect(failing.locator('.suite-groups')).toBeVisible();
    await expect(failing.locator('.suite-mark')).toHaveText('!');
  });

  // The number on a chip counts results that passed. Without the word, 0/2 next
  // to 2/2 was read as a browser that never started, which is the opposite of
  // what the row above them says.
  test('a browser chip says what its number counts', async ({ page }) => {
    await page.route(`${REPORT}/data/suites.json`, (route) =>
      route.fulfill({ json: splitEngineTree }),
    );
    await page.reload();

    const chromium = page.locator('.cb-engines-chip', { hasText: 'Chromium' });
    await expect(chromium).toContainText('0/2');
    await expect(chromium).toContainText('passed');
    await expect(chromium).toHaveAttribute('aria-label', 'Functional E2E on Chromium, 0 of 2 results passed');
  });

  // Selecting a browser that had failures used to leave its pale background in
  // place under white text, so the label disappeared at the moment it mattered.
  test('the chosen browser stays legible and keeps its tick after the replay', async ({ page }) => {
    await page.route(`${REPORT}/data/suites.json`, (route) =>
      route.fulfill({ json: splitEngineTree }),
    );
    await page.reload();

    const chromium = page.locator('.cb-engines-chip', { hasText: 'Chromium' });
    const webkit = page.locator('.cb-engines-chip', { hasText: 'WebKit' });
    await chromium.click();

    // polled rather than read once: the chip fades into its selected colours,
    // and a single sample lands somewhere in the middle of that
    await expect
      .poll(() =>
        chromium.evaluate((node) => {
          const style = getComputedStyle(node);
          return [style.color, style.backgroundColor].join(' on ');
        }),
      )
      .toBe('rgb(255, 255, 255) on rgb(36, 80, 200)');

    // which browser was replayed has to survive the console scrolling on
    await expect(chromium.locator('.cb-ran')).toBeHidden();
    await page.getByRole('button', { name: /run Functional E2E on Chromium/i }).click();
    await expect(page.locator('#runnerResults')).toBeVisible();

    await expect(chromium.locator('.cb-ran')).toBeVisible();
    await expect(webkit.locator('.cb-ran')).toBeHidden();
  });

  // The runner used to play a suite as one block, so the moment the functional
  // suite started both of its chips came on and stayed on until it was done.
  // That is not what the run does: Playwright plays every case on one browser,
  // then every case again on the next. Recorded as it happens rather than
  // sampled at the end, because the end state of a correct run and of a run
  // that lit everything at once look the same.
  test('a suite replays one browser at a time', async ({ page }) => {
    await page.route(`${REPORT}/data/suites.json`, (route) =>
      route.fulfill({ json: parentEngineTree }),
    );
    await page.reload();

    await page.evaluate(() => {
      const seen: string[] = [];
      (window as unknown as { __lit: string[] }).__lit = seen;
      const read = () =>
        [...document.querySelectorAll<HTMLElement>('.cb-engines-chip')]
          .filter((chip) => chip.classList.contains('is-playing'))
          .map((chip) => `${chip.dataset.suite} / ${chip.dataset.engine}`)
          .join(' + ');
      const push = () => {
        const now = read();
        if (now && seen[seen.length - 1] !== now) seen.push(now);
      };
      new MutationObserver(push).observe(document.getElementById('suiteList')!, {
        subtree: true,
        attributes: true,
        attributeFilter: ['class'],
      });
    });

    await page.getByRole('button', { name: /run the qa suites/i }).click();
    await expect(page.getByRole('button', { name: /run again/i })).toBeEnabled();

    // one entry per browser, in the order the chips are drawn. An entry naming
    // two at once would mean the suite was played as a block again.
    expect(await page.evaluate(() => (window as unknown as { __lit: string[] }).__lit)).toEqual([
      'Functional E2E / Chromium',
      'Functional E2E / WebKit',
      'Visual Regression / Chromium',
    ]);
  });

  // The bar stopped at the pass rate and left the rest as track. The track is
  // grey and grey is skipped on this page, so twenty failures were being drawn
  // in the colour of tests that never ran.
  test('a suite bar carries every status the run recorded', async ({ page }) => {
    await reportWithFailures(page);
    await page.reload();
    await page.getByRole('button', { name: /run the qa suites/i }).click();
    await expect(page.locator('#runnerResults')).toBeVisible();

    const functional = page.locator('#resultCards .result-card').first();
    await expect(functional.locator('.bar .seg-failed')).toHaveCount(1);
    await expect(functional.locator('.bar .seg-broken')).toHaveCount(1);
    await expect(functional.locator('.bar .seg-passed')).toHaveCount(0);
    await expect(functional.locator('.bar-key')).toContainText('1 failed');
    await expect(functional.locator('.bar-key')).toContainText('1 broken');

    const segments = await functional.evaluate((card) =>
      [...card.querySelectorAll('.bar span')].map((span) => getComputedStyle(span).backgroundColor),
    );
    expect(segments.length).toBe(2);
    expect(new Set(segments).size).toBe(segments.length);
  });

  // Failed and broken shared one amber dot in the only place the page explains
  // the difference between them.
  test('every status in the legend is drawn differently', async ({ page }) => {
    await reportWithFailures(page);
    await page.reload();
    await page.getByRole('button', { name: /run the qa suites/i }).click();
    await expect(page.locator('#runnerResults')).toBeVisible();

    const dots = await page.locator('#ringLegend li .dot').evaluateAll((nodes) =>
      nodes.map((node) => {
        const style = getComputedStyle(node);
        return [style.backgroundColor, style.borderColor, style.borderWidth].join('|');
      }),
    );

    expect(dots.length).toBe(4);
    expect(new Set(dots).size).toBe(dots.length);
  });

  test('a clean run says nothing about traces', async ({ page }) => {
    await page.getByRole('button', { name: /run the qa suites/i }).click();
    await expect(page.locator('#runnerResults')).toBeVisible();

    await expect(page.locator('#notClean')).toBeHidden();
    await expect(page.locator('.ring-fill')).not.toHaveClass(/is-off/);
    await expect(page.locator('#statPassing')).not.toHaveClass(/is-off/);
  });

  test('the suites and the totals are the ones the report holds', async ({ page }) => {
    await expect(page.locator('#statTests')).toHaveText('4');
    await expect(page.locator('#statCases')).toHaveText('4');
    await expect(page.locator('#statPassing')).toHaveText('100%');
    await expect(page.locator('#statDuration')).toHaveText('1m 3s');

    const suites = page.locator('#suiteList .suite');
    await expect(suites).toHaveCount(2);
    await expect(suites.nth(0)).toContainText('Functional E2E');
    await expect(suites.nth(1)).toContainText('Visual Regression');
  });

  test('the suites keep a fixed order whichever way the report lists them', async ({ page }) => {
    // Served Visual Regression first on purpose, in the shape the report
    // actually publishes today. Allure does not keep its own top level in a
    // fixed order between runs either, the published site has come out both
    // ways round, and a tree already in the order asserted below would prove
    // nothing about it.
    const visualFirst = {
      name: 'suites',
      children: [
        { ...visualSuite, name: 'Visual Regression · Chromium' },
        { name: 'Functional E2E · Chromium', uid: 'uid-chromium', children: engineBranch('Chromium', 'e2e-playwright').children },
        { name: 'Functional E2E · WebKit', uid: 'uid-webkit', children: engineBranch('WebKit', 'webkit').children },
      ],
    };
    await page.route(`${REPORT}/data/suites.json`, (route) =>
      route.fulfill({ json: visualFirst }),
    );
    await page.reload();

    const suites = page.locator('#suiteList .suite');
    await expect(suites).toHaveCount(2);
    await expect(suites.nth(0)).toContainText('Functional E2E');
    await expect(suites.nth(1)).toContainText('Visual Regression');
  });

  test('a suite opens on the areas it covers', async ({ page }) => {
    const suite = page.locator('#suiteList .suite').first();
    // The row that says the report is still being read is a .suite as well, and
    // it has no areas at all, so the hidden assertion below would pass against
    // it and the click would land on a head with nothing behind it. Waiting for
    // a name that only the rendered column has closes that door.
    await expect(suite.locator('.suite-name')).toHaveText('Functional E2E');
    await expect(suite.locator('.suite-groups')).toBeHidden();

    await suite.locator('.suite-head').click();

    await expect(suite.locator('.suite-groups')).toBeVisible();
    await expect(suite.locator('.suite-groups li').first()).toContainText('Authentication');
  });

  // Target names the application under test, an address worth opening rather
  // than only reading, so it is the one environment row rendered as a link.
  test('the target environment row is a link to the application under test', async ({ page }) => {
    // The environment card is drawn once the replay finishes, alongside the
    // ring and the trend, not on the bare page load.
    await page.getByRole('button', { name: /run the qa suites/i }).click();
    await expect(page.locator('#runnerResults')).toBeVisible();

    const target = page.locator('#envList a', { hasText: 'https://automationexercise.com' });
    await expect(target).toHaveAttribute('href', 'https://automationexercise.com');
    await expect(target).toHaveAttribute('target', '_blank');
    await expect(target).toHaveAttribute('rel', 'noopener');
  });

  test('the run replays the report and then opens it', async ({ page }) => {
    await expect(page.locator('#runnerResults')).toBeHidden();

    await page.getByRole('button', { name: /run the qa suites/i }).click();

    await expect(page.locator('#consoleLog')).toContainText('TC-01: a new visitor can register');
    await expect(page.locator('#consoleLog')).toContainText('VR-02: featured products grid');
    await expect(page.locator('#consoleLog')).toContainText('4 tests passed');

    await expect(page.locator('#runnerResults')).toBeVisible();
    await expect(page.locator('#resultCards .result-card')).toHaveCount(2);
    await expect(page.locator('#reportLink')).toHaveAttribute('href', `${REPORT}/#`);
    // embedded where there is room for it; on a phone the link above is the way
    if (!onAPhone(page)) {
      await expect(page.locator('#allureFrame')).toHaveAttribute('src', `${REPORT}/#`);
    }
    await expect(page.getByRole('button', { name: /run again/i })).toBeEnabled();
  });

  // Publishing the report is not atomic, so a file can be missing for a moment
  // while a deploy replaces it. A page that gave up on the first 404 would tell
  // a visitor the suite is broken on the strength of a race.
  test('a widget that is missing for a moment does not cost the page', async ({ page }) => {
    let asked = 0;
    await page.route(`${REPORT}/data/suites.json`, async (route) => {
      asked += 1;
      if (asked === 1) return route.fulfill({ status: 404, body: 'not yet' });
      return route.fallback();
    });

    await page.reload();

    await expect(page.locator('#statTests')).toHaveText('4');
    await expect(page.locator('#suiteList .suite')).toHaveCount(2);
    expect(asked).toBeGreaterThan(1);
  });

  // The trend and the environment come from their own files. Losing one of
  // those should cost that panel, not the run and not the rest of the board.
  test('a panel whose widget never arrives hides itself', async ({ page }) => {
    await page.route(`${REPORT}/widgets/environment.json`, (route) => route.abort());
    await page.reload();

    await page.getByRole('button', { name: /run the qa suites/i }).click();
    await expect(page.locator('#runnerResults')).toBeVisible();

    await expect(page.locator('#envCard')).toBeHidden();
    await expect(page.locator('#ringWrap svg')).toBeVisible();
    await expect(page.locator('#resultCards .result-card')).toHaveCount(2);
  });

  test('the history chart falls back to test counts without the duration widget', async ({ page }) => {
    await page.route(`${REPORT}/widgets/duration-trend.json`, (route) => route.abort());
    await page.reload();

    await page.getByRole('button', { name: /run the qa suites/i }).click();
    await expect(page.locator('#runnerResults')).toBeVisible();

    await expect(page.locator('#trendCard')).toBeVisible();
    await expect(page.locator('#trend .trend-col')).toHaveCount(2);
    await expect(page.locator('#trendNote')).toContainText('Tests carried by');
    // the run that had a failure is the one marked
    await expect(page.locator('#trend .trend-col.is-fail')).toHaveCount(1);
  });

  test('an unreachable report says so instead of showing an empty runner', async ({ page }) => {
    await page.route(`${REPORT}/data/suites.json`, (route) => route.abort());
    await page.reload();

    await expect(page.locator('#consoleLog')).toContainText('Could not read the published report');
    await expect(page.locator('#consoleLog')).toContainText(REPORT);
    await expect(page.getByRole('button', { name: /open the report/i })).toBeEnabled();
  });

  /* Twenty runs in the history chart used to make the whole page 395px wider
     than an iPhone. Each column refused to go narrower than the "#564" printed
     under it, and the card and the grid row above it size to their content, so
     the overflow climbed all the way to <html> and the page scrolled sideways.
     The published report carries twenty runs; the fixture above carries two,
     which is why nothing here ever saw it. What is asserted is the page's own
     width rather than the chart's, because that is the thing a visitor feels. */
  /* The report is a desktop application with no viewport meta: it lays itself
     out at 980px and its side nav alone is 184px, so in the ~350px a phone
     gives this frame the nav takes half and nothing else fits. It also keeps
     its own theme, so a dark page got a tall white rectangle set into it. On
     a phone the page ends on the button that opens it in a tab, and the frame
     is not merely hidden - it is never fetched. */
  test('the embedded report is not shown, nor fetched, on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 700 });
    let fetched = false;
    await page.route(`${REPORT}/`, (route) => {
      fetched = true;
      return route.fulfill({ contentType: 'text/html', body: '<h1>Allure report</h1>' });
    });
    await page.reload();

    await page.getByRole('button', { name: /run the qa suites/i }).click();
    await expect(page.locator('#runnerResults')).toBeVisible();

    await expect(page.locator('#allureFrame')).toBeHidden();
    await expect(page.locator('#allureFrame')).not.toHaveAttribute('src', /./);
    expect(fetched).toBe(false);

    // the way to it stays, and the footer comes straight after
    const link = page.locator('#reportLink');
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', new RegExp(REPORT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    const bar = await page.locator('.allure-embed').boundingBox();
    const foot = await page.locator('.foot').boundingBox();
    expect(foot!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height - 1);
  });

  test('on a wide screen the report is still embedded', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.reload();
    await page.getByRole('button', { name: /run the qa suites/i }).click();
    await expect(page.locator('#runnerResults')).toBeVisible();
    await expect(page.locator('#allureFrame')).toBeVisible();
    await expect(page.locator('#allureFrame')).toHaveAttribute('src', /./);
  });

  test('a full history chart does not push the page sideways on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 700 });
    const runs = Array.from({ length: 20 }, (_, i) => ({ data: { duration: 40000 + i * 1500 } }));
    await page.route(`${REPORT}/widgets/duration-trend.json`, (route) => route.fulfill({ json: runs }));
    await page.route(`${REPORT}/widgets/history-trend.json`, (route) =>
      route.fulfill({
        json: Array.from({ length: 20 }, (_, i) => ({
          buildOrder: 564 + i,
          data: { failed: i === 3 ? 1 : 0, broken: 0, passed: 4, total: 4 },
        })),
      }),
    );
    await page.reload();

    await page.getByRole('button', { name: /run the qa suites/i }).click();
    await expect(page.locator('#runnerResults')).toBeVisible();
    await expect(page.locator('#trend .trend-col')).toHaveCount(20);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
});

test.describe('tools page', () => {
  test('projects links to the tools page', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#projects a[href="tools.html"]')).toBeVisible();
  });

  test('the tools page lists the scaffolder with its repository', async ({ page }) => {
    await page.goto('/tools.html');
    await expect(
      page.locator('a[href="https://github.com/ella79/create-agentic-playwright-project"]'),
    ).toBeVisible();
  });

  test('the tools page returns to the portfolio', async ({ page }) => {
    await page.goto('/tools.html');
    await expect(page.locator('a[href="index.html#projects"]').first()).toBeVisible();
  });
});

/* iPhone 13 in Safari, with the browser's own bars on screen: 390 wide and
   about 660 tall. The bar used to put 460px of menu inside 348px of screen
   here, with Reads and Contact past the right edge under a fade. */
test.describe('the bar on a phone', () => {
  test.use({ viewport: { width: 390, height: 660 } });

  test('the menu fits the screen, with nothing past its right edge', async ({ page }) => {
    await page.goto('/');
    const fit = await page.evaluate(() => {
      const nav = document.getElementById('nav')!;
      return { hidden: nav.scrollWidth - nav.clientWidth, bar: document.getElementById('bar')!.offsetHeight };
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
    await expect(page.locator('#navMore')).toBeVisible();
    await expect(page.locator('.nav a[href="#reads"]')).toBeHidden();
  });

  test('More opens Reads and Contact, and closes again', async ({ page }) => {
    await page.goto('/');
    await page.locator('#navMore').click();
    await expect(page.locator('#navMore')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.nav a[href="#reads"]')).toBeVisible();
    await expect(page.locator('.nav a[href="#contact"]')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.locator('.nav a[href="#reads"]')).toBeHidden();
    await expect(page.locator('#navMore')).toHaveAttribute('aria-expanded', 'false');
  });

  test('a section behind More is marked on the button that holds it', async ({ page }) => {
    await page.goto('/');
    await page.locator('#navMore').click();
    await page.locator('.nav a[href="#reads"]').click();
    await expect(page.locator('#navMore')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('.nav a[href="#reads"]'), 'the panel stays open over the page').toBeHidden();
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
    const tops = await page.locator('#nav > a, #navMore').evaluateAll(
      (els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().top)))],
    );
    expect(tops).toHaveLength(1);
    await expect(page.locator('#nav > a')).toHaveCount(5);
  });

  test('More holds Reads, Contact, the theme switch and the CV', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#theme')).toBeHidden();
    await page.locator('#navMore').click();
    for (const name of ['Reads', 'Contact', 'Theme', 'CV']) {
      await expect(page.locator('#navExtra').getByText(name, { exact: true })).toBeVisible();
    }
    // the panel is a list, so every row is big enough to tap
    const heights = await page.locator('#navExtra a, #navExtra button').evaluateAll(
      (els) => els.map((e) => Math.round(e.getBoundingClientRect().height)),
    );
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(42);
  });

  test('the CV in the panel is still the PDF, and there is only one of it', async ({ page }) => {
    await page.goto('/');
    await page.locator('#navMore').click();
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
    await page.locator('#navMore').click();
    await expect(page.locator('#navExtra')).toBeVisible();

    const before = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.locator('#theme').click();
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).not.toBe(before);
    await expect(page.locator('#navExtra')).toBeHidden();

    // and it is still the switch, not a one-way trip: open again and go back
    await page.locator('#navMore').click();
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
      return [of(e), of(e, '::before'), of(e, '::after'), ...[...e.querySelectorAll('*')].map((k) => of(k))];
    });
    expect(filters.filter((f) => f && f !== 'none')).toEqual([]);
    // and it is still a visible bar, not a transparent one
    expect(await bar.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
  });

  /* The footer is the one bar that is not pinned on a phone: two fixed strips
     would leave the screen to the content between them. */
  test('the footer is not pinned, so only the top bar holds its place', async ({ page }) => {
    await page.goto('/');
    expect(await page.locator('.foot').evaluate((e) => getComputedStyle(e).position)).not.toBe('fixed');
  });
});

test.describe('the bar without javascript', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 390, height: 660 } });

  test('every link and both utilities are still in the bar, and More is not', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.nav a[href="#reads"]')).toBeVisible();
    await expect(page.locator('.nav a[href="#contact"]')).toBeVisible();
    await expect(page.locator('#navMore')).toBeHidden();
    /* The script is what moves these two into the panel and hides the logo.
       With no script to run, they stay where the markup put them, so nothing
       a visitor needs is behind a button that never appears. */
    await expect(page.locator('#theme')).toBeVisible();
    await expect(page.locator('.bar a[href$="Emanuela-Telescu-CV.pdf"]')).toBeVisible();
    await expect(page.locator('.bar .mark')).toBeVisible();
  });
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

test.describe('the CV', () => {
  test('is the PDF, and the page that duplicated it is gone', async ({ page }) => {
    const pdf = await page.request.get('/assets/cv/Emanuela-Telescu-CV.pdf');
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()['content-type']).toContain('pdf');

    const gone = await page.request.get('/cv.html');
    expect(gone.status()).toBe(404);
  });
});
