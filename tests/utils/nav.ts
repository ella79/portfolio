import type { Page } from '@playwright/test';
import { navMore } from './selectors';

/* On a phone the theme switch, the CV button, Reads and Contact live behind
   the bar's More button; on a wide screen they sit in the row itself. Open the
   panel only when what the test wants is not already on show, so one test
   reads both ways round. */
export const barTool = async (page: Page, locator: string) => {
  const el = page.locator(locator);
  if (!(await el.isVisible())) await navMore(page).click();
  return el;
};

export const onAPhone = (page: Page) => (page.viewportSize()?.width ?? 0) <= 640;

/* Hover states are gated on a pointer that can rest on a thing without
   pressing it, because a finger cannot: a touch browser fires hover on tap
   and then leaves it on, so a tapped card stayed lifted until something else
   was tapped. A test that hovers therefore asks the page first. */
export const canHover = (page: Page) =>
  page.evaluate(() => matchMedia('(hover:hover) and (pointer:fine)').matches);

export const navClick = async (page: Page, hash: string) => {
  const link = page.locator(`.nav a[href="${hash}"]`);
  if (!(await link.isVisible())) await navMore(page).click();
  await link.click();
};
