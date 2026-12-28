import { test, expect } from '@playwright/test';

test.describe('Arabic Diraco front page', () => {
  test('has the logo, the menu and the search field at the top', async ({ page, isMobile }) => {
    await page.goto('/');

    const top = page.locator('header.ad-topbar');
    await expect(top.getByRole('link', { name: 'Arabic Diraco home' })).toHaveAttribute('href', '/');
    await expect(top.getByRole('combobox').or(top.getByRole('searchbox')).first()).toBeVisible();

    if (!isMobile) {
      const menu = page.getByRole('navigation', { name: 'Main menu' });
      for (const name of ['Online Banking', 'Markets', 'HomeNet']) await expect(menu.getByRole('link', { name, exact: true })).toBeVisible();
    }
  });

  test('stays light on a device that is set to dark', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/privacy');
    const [paper, ink] = await page.evaluate(() => [document.documentElement, document.querySelector('h1')!].map((e, i) => getComputedStyle(e)[i ? 'color' : 'backgroundColor']));
    expect(paper).toBe('rgb(255, 255, 255)');
    expect(ink).not.toBe('rgb(255, 255, 255)');
  });
});
