import { test, expect } from '@playwright/test';

/** What a visitor makes stays in their own browser, so these tests need no account and no bank. */

test('someone makes a card, saves a picture of it and finds it on their profile', async ({ page }) => {
  await page.goto('/Banking/card');

  // On a phone the choices are behind tabs; on a computer they all stand next to the card.
  const tab = page.getByRole('button', { name: 'Name', exact: true });
  if (await tab.isVisible()) await tab.click();
  await page.getByLabel('Name on the card').fill('Layla');
  await expect.poll(() => page.evaluate(() => Object.values(localStorage).some((v) => v.includes('Layla')))).toBe(true);

  const save = page.getByRole('button', { name: 'Save', exact: true });
  if (await save.isVisible()) await save.click();
  const picture = page.getByRole('button', { name: 'Picture', exact: true });
  await expect(picture).toBeEnabled({ timeout: 20_000 });
  const [file] = await Promise.all([page.waitForEvent('download'), picture.click()]);
  expect(file.suggestedFilename()).toBe('my-card.png');

  await page.goto('/profile');
  await expect(page.getByRole('link', { name: 'Your card: change it' })).toBeVisible();
});

test('the picture next to "Saved" opens the profile, and shows what someone chose', async ({ page }) => {
  await page.goto('/');
  const me = page.locator('header.ad-topbar').getByRole('link', { name: /^(Your profile|Log in)/ });
  await expect(me).toBeVisible();
  // With login keys the picture leads to the login page first; that is not what this test is about.
  test.skip((await me.getAttribute('href')) !== '/profile', 'needs a website without login keys');

  const before = await me.locator('img').getAttribute('src');
  await me.click();
  await expect(page).toHaveURL(/\/profile$/);

  await page.getByRole('button', { name: /name and picture/i }).click();
  await page.getByLabel('Your name').fill('Layla');
  await page.locator('label.face').nth(1).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Layla');
  await expect.poll(() => me.locator('img').getAttribute('src')).not.toBe(before);
});
