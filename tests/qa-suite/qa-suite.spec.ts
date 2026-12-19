import { test, expect, type Page } from '@playwright/test';

import {
  REPORT,
  allureFrame,
  bothShapesTree,
  consoleLog,
  engineBranch,
  onAPhone,
  parentEngineTree,
  reportWithFailures,
  runnerResults,
  splitEngineTree,
  stubCleanReport,
  suiteMark,
  suiteRows,
  twoEngineTree,
  visualSuite,
} from '../utils';

test.describe('qa suite runner', () => {
  test.beforeEach(async ({ page }) => {
    await stubCleanReport(page);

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
    // What is asserted is that nothing happened, so there is nothing to wait
    // for: the wait is the test. 1500ms is past the page's own retry.
    // eslint-disable-next-line playwright/no-wait-for-timeout
    await page.waitForTimeout(1500);
    await expect(page.locator('#runSuites .run-label')).toHaveText(/run the qa suites/i);
    await expect(consoleLog(page)).toContainText('Waiting for a run');
  });

  test('opening the page without #run leaves the runner waiting', async ({ page }) => {
    await expect(page.getByRole('button', { name: /run the qa suites/i })).toBeEnabled();
    await expect(consoleLog(page)).toContainText('Waiting for a run');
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
      children: [
        {
          ...twoEngineTree.children[0],
          children: [...twoEngineTree.children[0].children].reverse(),
        },
      ],
    };
    await page.route(`${REPORT}/data/suites.json`, (route) => route.fulfill({ json: webkitFirst }));
    await page.reload();

    const functional = suiteRows(page).first();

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
  // The assertions are in filterBehaviour below, which runs once per shape
  // inside a test.step; the rule only looks at the test body.
  // eslint-disable-next-line playwright/expect-expect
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

    const functional = suiteRows(page).first();
    const visual = suiteRows(page).nth(1);
    const webkit = functional.locator('.cb-engines-chip', { hasText: 'WebKit' });
    await expect(webkit).toBeVisible();

    await webkit.click();
    // the console names what it is about to replay, rather than always Chromium
    await expect(page.locator('#consoleBrowser')).toContainText('WebKit');
    await expect(webkit).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: /run Functional E2E on WebKit/i }).click();
    await expect(consoleLog(page)).toContainText('2 tests passed');
    await expect(consoleLog(page)).toContainText('on WebKit');
    // no Chromium, and no visual case that never ran on WebKit
    await expect(consoleLog(page)).not.toContainText('VR-01');

    /* The report follows the selection rather than opening at the top of a run
       the reader did not ask to see. The link carries that on every screen;
       the frame only exists to carry it where the report is embedded at all,
       which a phone is not. */
    await expect(page.locator('#reportLink')).toHaveAttribute(
      'href',
      `${REPORT}/#suites/uid-webkit`,
    );
    if (!onAPhone(page)) {
      await expect(allureFrame(page)).toHaveAttribute('src', `${REPORT}/#suites/uid-webkit`);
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
    await expect(consoleLog(page)).toContainText('VR-01: site header');
    await expect(consoleLog(page)).not.toContainText('TC-17');
    await expect(page.locator('#reportLink')).toHaveAttribute(
      'href',
      `${REPORT}/#suites/uid-visual`,
    );
    if (!onAPhone(page)) {
      await expect(allureFrame(page)).toHaveAttribute('src', `${REPORT}/#suites/uid-visual`);
    }

    // pressing it again gives the whole run back, once this replay has ended
    await expect(runner).toBeEnabled();
    await chromium.click();
    await expect(chromium).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('button', { name: /run the qa suites/i })).toBeEnabled();
    await expect(page.locator('#reportLink')).toHaveAttribute('href', `${REPORT}/#`);
    if (!onAPhone(page)) {
      await expect(allureFrame(page)).toHaveAttribute('src', `${REPORT}/#`);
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
    const suites = suiteRows(page);
    await expect(suiteMark(suites.nth(0))).toHaveText('!');
    await expect(suiteMark(suites.nth(1))).toHaveText('✓');

    await page.getByRole('button', { name: /run the qa suites/i }).click();

    // failed and broken are different things and the console says which is which
    await expect(consoleLog(page)).toContainText('broken');
    await expect(consoleLog(page)).toContainText('2 tests passed, 1 failed, 1 broken');

    await expect(runnerResults(page)).toBeVisible();
    await expect(page.locator('.ring-v')).toHaveText('50%');
    await expect(page.locator('.ring-fill')).toHaveClass(/is-off/);

    // Hovering a chart used to repeat the number printed on it. Both the ring
    // and the bar segments name the suite and what it came out as, so a reader
    // can tell where the missing half went without opening the report.
    await expect(page.locator('.ring title')).toContainText('Functional E2E: 1 failed, 1 broken');
    await expect(page.locator('.ring title')).toContainText('Visual Regression: 2 passed');
    await expect(
      page.locator('#resultCards .result-card').first().locator('.bar .seg-failed'),
    ).toHaveAttribute('title', /Functional E2E: 1 failed of 2/);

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

    const failing = suiteRows(page).nth(0);
    const clean = suiteRows(page).nth(1);

    await expect(suiteMark(failing)).toHaveText('!');
    await expect(suiteMark(failing)).toHaveClass(/is-off/);
    await expect(suiteMark(failing)).toHaveAttribute('aria-label', /did not pass/);
    await expect(suiteMark(clean)).toHaveText('✓');
    await expect(suiteMark(clean)).not.toHaveClass(/is-off/);

    // opening the row is the chevron's job, and the verdict does not move for it
    await failing.locator('.suite-head').click();
    await expect(failing.locator('.suite-groups')).toBeVisible();
    await expect(suiteMark(failing)).toHaveText('!');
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
    await expect(chromium).toHaveAttribute(
      'aria-label',
      'Functional E2E on Chromium, 0 of 2 results passed',
    );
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
    await expect(runnerResults(page)).toBeVisible();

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
    await expect(runnerResults(page)).toBeVisible();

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
    await expect(runnerResults(page)).toBeVisible();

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
    await expect(runnerResults(page)).toBeVisible();

    await expect(page.locator('#notClean')).toBeHidden();
    await expect(page.locator('.ring-fill')).not.toHaveClass(/is-off/);
    await expect(page.locator('#statPassing')).not.toHaveClass(/is-off/);
  });

  test('the suites and the totals are the ones the report holds', async ({ page }) => {
    await expect(page.locator('#statTests')).toHaveText('4');
    await expect(page.locator('#statCases')).toHaveText('4');
    await expect(page.locator('#statPassing')).toHaveText('100%');
    await expect(page.locator('#statDuration')).toHaveText('1m 3s');

    const suites = suiteRows(page);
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
        {
          name: 'Functional E2E · Chromium',
          uid: 'uid-chromium',
          children: engineBranch('Chromium', 'e2e-playwright').children,
        },
        {
          name: 'Functional E2E · WebKit',
          uid: 'uid-webkit',
          children: engineBranch('WebKit', 'webkit').children,
        },
      ],
    };
    await page.route(`${REPORT}/data/suites.json`, (route) => route.fulfill({ json: visualFirst }));
    await page.reload();

    const suites = suiteRows(page);
    await expect(suites).toHaveCount(2);
    await expect(suites.nth(0)).toContainText('Functional E2E');
    await expect(suites.nth(1)).toContainText('Visual Regression');
  });

  test('a suite opens on the areas it covers', async ({ page }) => {
    const suite = suiteRows(page).first();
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
    await expect(runnerResults(page)).toBeVisible();

    const target = page.locator('#envList a', { hasText: 'https://automationexercise.com' });
    await expect(target).toHaveAttribute('href', 'https://automationexercise.com');
    await expect(target).toHaveAttribute('target', '_blank');
    await expect(target).toHaveAttribute('rel', 'noopener');
  });

  test('the run replays the report and then opens it', async ({ page }) => {
    await expect(runnerResults(page)).toBeHidden();

    await page.getByRole('button', { name: /run the qa suites/i }).click();

    await expect(consoleLog(page)).toContainText('TC-01: a new visitor can register');
    await expect(consoleLog(page)).toContainText('VR-02: featured products grid');
    await expect(consoleLog(page)).toContainText('4 tests passed');

    await expect(runnerResults(page)).toBeVisible();
    await expect(page.locator('#resultCards .result-card')).toHaveCount(2);
    await expect(page.locator('#reportLink')).toHaveAttribute('href', `${REPORT}/#`);
    // embedded where there is room for it; on a phone the link above is the way
    if (!onAPhone(page)) {
      await expect(allureFrame(page)).toHaveAttribute('src', `${REPORT}/#`);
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
    await expect(suiteRows(page)).toHaveCount(2);
    expect(asked).toBeGreaterThan(1);
  });

  // The trend and the environment come from their own files. Losing one of
  // those should cost that panel, not the run and not the rest of the board.
  test('a panel whose widget never arrives hides itself', async ({ page }) => {
    await page.route(`${REPORT}/widgets/environment.json`, (route) => route.abort());
    await page.reload();

    await page.getByRole('button', { name: /run the qa suites/i }).click();
    await expect(runnerResults(page)).toBeVisible();

    await expect(page.locator('#envCard')).toBeHidden();
    await expect(page.locator('#ringWrap svg')).toBeVisible();
    await expect(page.locator('#resultCards .result-card')).toHaveCount(2);
  });

  test('the history chart falls back to test counts without the duration widget', async ({
    page,
  }) => {
    await page.route(`${REPORT}/widgets/duration-trend.json`, (route) => route.abort());
    await page.reload();

    await page.getByRole('button', { name: /run the qa suites/i }).click();
    await expect(runnerResults(page)).toBeVisible();

    await expect(page.locator('#trendCard')).toBeVisible();
    await expect(page.locator('#trend .trend-col')).toHaveCount(2);
    await expect(page.locator('#trendNote')).toContainText('Tests carried by');
    // the run that had a failure is the one marked
    await expect(page.locator('#trend .trend-col.is-fail')).toHaveCount(1);
  });

  test('an unreachable report says so instead of showing an empty runner', async ({ page }) => {
    await page.route(`${REPORT}/data/suites.json`, (route) => route.abort());
    await page.reload();

    await expect(consoleLog(page)).toContainText('Could not read the published report');
    await expect(consoleLog(page)).toContainText(REPORT);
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
    await expect(runnerResults(page)).toBeVisible();

    await expect(allureFrame(page)).toBeHidden();
    await expect(allureFrame(page)).not.toHaveAttribute('src', /./);
    expect(fetched).toBe(false);

    // the way to it stays, and the footer comes straight after
    const link = page.locator('#reportLink');
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute(
      'href',
      new RegExp(REPORT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
    );
    const bar = await page.locator('.allure-embed').boundingBox();
    const foot = await page.locator('.foot').boundingBox();
    expect(foot!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height - 1);
  });

  test('on a wide screen the report is still embedded', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.reload();
    await page.getByRole('button', { name: /run the qa suites/i }).click();
    await expect(runnerResults(page)).toBeVisible();
    await expect(allureFrame(page)).toBeVisible();
    await expect(allureFrame(page)).toHaveAttribute('src', /./);
  });

  test('a full history chart does not push the page sideways on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 700 });
    const runs = Array.from({ length: 20 }, (_, i) => ({ data: { duration: 40000 + i * 1500 } }));
    await page.route(`${REPORT}/widgets/duration-trend.json`, (route) =>
      route.fulfill({ json: runs }),
    );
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
    await expect(runnerResults(page)).toBeVisible();
    await expect(page.locator('#trend .trend-col')).toHaveCount(20);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
});
