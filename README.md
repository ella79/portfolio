# Personal landing page

Portfolio and CV for **Emanuela Telescu**, Senior QA Automation Engineer.
Live at <https://ella79.github.io/portfolio/>.

Static HTML, CSS and vanilla JavaScript. No framework, no build step, no runtime
dependencies. Loading a page reaches one third party, Google Fonts. Sending the
contact form reaches a second, Formspree, which is the only one that receives
anything you typed; both are named in the privacy policy, and the Content
Security Policy on every page allows those two origins and nothing else.

## Layout

```
.
|-- index.html                   # the landing page
|-- qa-suite.html                # the QA suite runner, reading the published Allure report
|-- tools.html                   # the tooling behind the suites, named and explained
|-- privacy.html                 # privacy policy
|-- terms.html                   # terms of use
|-- 404.html                     # what GitHub Pages serves for an unknown path
|-- assets/
|   |-- css/site.css             # the design system every page is built on
|   |-- css/qa-runner.css        # the runner page and its dashboard
|   |-- css/legal.css            # the two legal pages
|   |-- js/theme.js              # light or dark, remembered, applied before the first paint
|   |-- js/home.js               # the landing page's own behaviour
|   |-- js/qa-suite.js           # reads the Allure report and replays the run it recorded
|   |-- img/                     # photo, favicon, social icons
|   \-- cv/                      # the two page PDF the CV button hands over
|-- contract/                    # what qa-suite.html reads out of the suite's Allure report
|-- scripts/serve.mjs            # the static server the tests and previews run on
|-- scripts/verify-contract.mjs  # checks a report, published or on disk, against the contract
|-- scripts/ci-summary.mjs       # turns the Playwright JSON report into the summary CI draws
|-- tests/home/                  # the landing page itself
|-- tests/bar/                   # the top bar, on a phone and without javascript
|-- tests/qa-suite/              # the suite runner and its dashboard
|-- tests/projects/              # the project cards and the tools page
|-- tests/routing/               # addresses, old anchors, the not found page
|-- tests/legal/                 # privacy and terms
|-- tests/assets/                # cache busting tokens, and the CV
|-- tests/utils/                 # named selectors, bar helpers, Allure report fixtures
|-- tests/fixtures/              # five stand-in Allure reports, for the contract check
|-- playwright.config.ts         # two projects: desktop Chromium and a Pixel 7
|-- tsconfig.json                # types for the suite; the site itself has no build step
|-- eslint.config.mjs            # eslint, typescript-eslint and eslint-plugin-playwright
|-- sitemap.xml, robots.txt      # what search engines are pointed at
|-- .github/workflows/           # ci.yml, contract.yml, deploy.yml
\-- SECURITY.md, LICENSE.md      # hardening, and all rights reserved
```

## Run it

```bash
yarn install
yarn serve          # http://127.0.0.1:8000
yarn playwright:install:chromium
yarn test            # 89 cases, on two projects
yarn lint            # eslint, with the Playwright rules
yarn typecheck       # tsc --noEmit over tests/ and the config
yarn format          # prettier --write; yarn format:check in CI
```

Serve the folder rather than opening the files: the Content Security Policy and
the relative paths behave differently over `file://`. `scripts/serve.mjs` is a
few lines of Node with no dependencies, and it answers an unknown path with
`404.html` and a 404 the way GitHub Pages does.

## Tests

One file per area, under `tests/<area>/<area>.spec.ts`, mirroring the layout of
[agentic-playwright-suite](https://github.com/ella79/agentic-playwright-suite).
`tests/utils/` holds what more than one of them needs: names for the selectors
the suite reaches for repeatedly, the helpers that open the phone bar and ask
the browser whether it can hover, and the Allure report fixtures the runner page
is served.

There is no page object layer, on purpose. These tests are white box against a
single static page: most of them assert computed CSS, geometry and document
overflow, and each asks something different of the same element, so a page
object would wrap the same selectors in another layer without removing any
duplication.

Every check runs twice, on desktop Chromium and on a Pixel 7 viewport, so the
count on a green run is double the number of cases written. It covers the paths
a visitor actually takes: navigation and scroll state, the phone bar and the
sections it folds behind "More", the theme switch, the expandable timeline, the
skills radar and its chips, the contact form, the project cards, the QA suite
runner and its dashboard, the alternating section bands, and the not found page.

All of it is hermetic. The runner page reads a report published by another
repository, and the tests serve that report themselves rather than fetching it,
so what is under test is what the page does with the numbers, not whether GitHub
Pages answered today. That is also what makes the interesting cases testable at
all: a run carrying failures, a widget missing mid publish, a report that never
answers, an engine label the suite changed underneath.

## CI

Four jobs, and the shape is deliberate. GitHub draws the graph on the run page
from the `needs` between them.

```
static

contract ─┐
          ├─→ summary
smoke ────┘
```

`static` is typecheck, eslint and prettier, and it is on its own: a formatting
slip should not hide which tests fell over. `contract` and `smoke` run side by
side. `summary` waits for both and writes a
markdown summary onto the run page: totals, a split per project, the slowest
five, and a mermaid chart. It runs even when the suite went red, because that is
exactly when somebody wants to see what fell over without downloading an
artifact. A run that never started is reported as a failure, not as zero
failures out of zero tests.

Runs are serialised per branch: a new push cancels the one already in flight
rather than racing it.

## The report contract

`qa-suite.html` reads the Allure report that
[agentic-playwright-suite](https://github.com/ella79/agentic-playwright-suite)
publishes: a dependency across two repositories with no build step between them,
so it is written down rather than assumed.

`contract/allure-report.contract.json` states exactly what this site consumes,
down to the fields and the two top level suite names. Everything the page does
not touch is free to change without warning.

`scripts/verify-contract.mjs` checks a report against it, from either side:

```bash
node scripts/verify-contract.mjs                      # the published report, weekly, contract.yml
node scripts/verify-contract.mjs --base ./allure-report --expect-version 1
```

The second form is the one that prevents breakage rather than reporting it: the
suite's own pipeline runs it on a freshly generated report and fails the publish
instead of shipping one this page cannot read. The consumer states what it needs,
the provider verifies it. Nothing needs a token, the contract is a public file.

`tests/fixtures/` holds five stand-in reports: `report` satisfies the contract,
`report-two-engines` and `report-parent-engine` are shapes the suite has
published, and `report-drifted` has a suite renamed and a duration dropped. CI
verifies the first three pass and that the fourth fails - a checker that cannot
fail is not a checker. `report-half-engine` is read by nothing at present.

## Deployment

A push to `main` triggers `deploy.yml`, which uploads the repository as a Pages
artifact and publishes it. Deployments share a `concurrency` group, so two never
publish at once. Workflows run with `contents: read`; only the publish job is
granted `pages: write` and `id-token: write`.

## Three things to know before editing

**Bump the `?v=` token** on the stylesheets and scripts in every page whenever
one of those files changes. GitHub Pages lets a browser hold them past a deploy, so
without it a visitor keeps the old stylesheet against the new markup and the site
looks unchanged after a successful publish.

**Keep the copyright comment inside `assets/img/linkedin.svg`.** It comes from
Font Awesome Free under CC BY 4.0 and that comment is what satisfies the
attribution. `github.svg` is Simple Icons, CC0, which no longer carries the
LinkedIn mark at all, a fair signal of how closely that one is watched. Both are
CSS masks rather than images, so they take the link's colour instead of arriving
in their own blue or black; a replacement whose cut outs are drawn as white
shapes rather than as real holes will fill in solid under a mask. If either file
goes missing the plain word carries the link.

**`assets/cv/Emanuela-Telescu-CV.pdf` is the CV.** The site once carried a
second copy of it as an HTML page, `cv.html`, which nothing linked to and
which was not in the sitemap: it was reachable only by typing its address,
and every edit to the CV had to be made twice to keep the two in step. The
page is gone; the PDF the CV button hands over is the only copy.

## Licence

Copyright (c) 2026 Emanuela Telescu. All rights reserved. See `LICENSE.md`.
The design, code and written content of this site are not free to reuse.
