import type { Page } from '@playwright/test';

/** The contact form, filled with a plausible enquiry. */
export const fillContactForm = async (page: Page) => {
  await page.locator('#contact').scrollIntoViewIfNeeded();
  await page.fill('#name-f', 'Ana Popescu');
  await page.fill('#email-f', 'ana@example.com');
  await page.selectOption('#subject-f', 'Collaboration');
  await page.fill('#message-f', 'We are hiring a senior QA automation engineer for a remote role.');
};
