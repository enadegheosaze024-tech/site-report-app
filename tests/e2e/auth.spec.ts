import { test, expect } from '@playwright/test';

test.describe('Auth', () => {
  test('sign in page loads', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('h1')).toContainText('Sign In');
  });

  test('sign up toggle works', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Sign up/i }).click();
    await expect(page.locator('h1')).toContainText('Create Account');
  });

  test('password minimum length enforced', async ({ page }) => {
    await page.goto('/signup');
    await page.fill('input[type="password"]', 'short');
    await page.press('form', 'Enter');
    await expect(
      await page.locator('input[type="password"]').evaluate((el) => !el.checkValidity()),
    ).toBe(true);
  });
});
