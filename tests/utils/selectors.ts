import type { Locator, Page } from '@playwright/test';

/* The handful of selectors the suite reaches for again and again, named once.
   Not a page object layer: these are the page's own ids, given a name so a
   renamed id is one edit rather than fourteen. Everything else stays written
   out at the call site, because most of this suite asserts computed CSS and
   geometry and reads better against the selector it measured. */

/** The bar's More button, which holds the utilities on a phone. */
export const navMore = (page: Page) => page.locator('#navMore');

/** The runner's console, where a replay narrates itself. */
export const consoleLog = (page: Page) => page.locator('#consoleLog');

/** The board the runner draws once a replay has finished. */
export const runnerResults = (page: Page) => page.locator('#runnerResults');

/** Every suite row in the column, in the order the page draws them. */
export const suiteRows = (page: Page) => page.locator('#suiteList .suite');

/** The verdict at the head of one suite row. */
export const suiteMark = (suite: Locator) => suite.locator('.suite-mark');

/** The embedded Allure report, which only exists where there is room for it. */
export const allureFrame = (page: Page) => page.locator('#allureFrame');
