import type { Page } from '@playwright/test';

/* The Allure report fixtures the qa-suite page reads, served by the test.
   Plain builders and two route stubs rather than Playwright fixtures: nothing
   here needs to be injected into a test signature, and a describe that calls
   stubCleanReport in its own beforeEach says more plainly what it serves. */

// The page reads a report another repository publishes. Serving that report
// from the test keeps this suite hermetic: what is under test is what the
// page does with the numbers, not whether GitHub Pages answered today.
export const REPORT = 'https://ella79.github.io/agentic-playwright-suite';

export const result = (
  name: string,
  duration: number,
  status = 'passed',
  parameters: string[] = [],
) => ({
  name,
  status,
  parameters,
  time: { start: duration, stop: duration * 2, duration },
});

export const passing = (name: string, duration: number) => result(name, duration);

// the shape the suite publishes now: the engine is the branch, and the same
// engine name is on every result underneath it, which is how the page tells
// an engine apart from an area without reading tree position
export const engineBranch = (engine: string, project: string, status = 'passed') => ({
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
export const visualSuite = {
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

export const twoEngineTree = {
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
export const bothShapesTree = {
  name: 'suites',
  children: [twoEngineTree.children[0], visualSuite],
};

// The same run, published the way the suite labels it now: the engine is in
// the parent suite name, because Allure's own Overview reads only that level
// and was drawing both engines as one bar. Every suite carries its engine
// there, the single engine one included. The page folds them back under one
// parent, so everything below has to behave identically.
export const parentEngineTree = {
  name: 'suites',
  children: [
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
    { ...visualSuite, name: 'Visual Regression · Chromium' },
  ],
};

// the shape that made the chips unreadable: one engine green, the other red.
// Both ran; only one of them held.
export const splitEngineTree = {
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
export const reportWithFailures = async (page: Page) => {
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
                    children: [
                      passing('VR-01: site header', 4045),
                      passing('VR-02: featured grid', 3788),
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
};

/** The report as it is published on a good day: four cases, all green. */
export const stubCleanReport = async (page: Page) => {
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
      json: [
        {
          buildName: 'CI #124',
          buildUrl: 'https://github.com/ella79/agentic-playwright-suite/actions/runs/1',
        },
      ],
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
};
