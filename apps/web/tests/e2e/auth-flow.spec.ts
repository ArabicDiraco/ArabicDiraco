import { test, expect } from '@playwright/test';

/** Logging in happens at Authentic, our own login server. The website itself never asks for a password. */
test.describe('Arabic Diraco login', () => {
  test('explains itself without asking for a password', async ({ page }) => {
    await page.goto('/auth');
    await expect(page).toHaveTitle(/Sign in/i);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
  });

  test('the old address for registering still leads somewhere', async ({ page }) => {
    await page.goto('/register');
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
    await expect(page.getByRole('link').first()).toBeVisible();
  });
});
