import { test, expect } from '@playwright/test';

test.describe('projects', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.locator('#projects').scrollIntoViewIfNeeded();
  });

  test('every project carries its repository', async ({ page }) => {
    await expect(
      page.locator('#projects .proj a[href="https://github.com/ella79/agentic-playwright-suite"]'),
    ).toBeVisible();
    await expect(
      page.locator('#projects .card a[href="https://github.com/ella79/portfolio"]'),
    ).toBeVisible();
  });

  // Deployment links are the first thing someone opens from a repository, so
  // the card carries them rather than making a visitor find them on GitHub.
  test('the suite card links what CI publishes', async ({ page }) => {
    const card = page.locator('#projects .proj');
    for (const path of ['', 'metrics/', 'playwright-report/']) {
      await expect(
        card.locator(`a[href="https://ella79.github.io/agentic-playwright-suite/${path}"]`),
      ).toBeVisible();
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
