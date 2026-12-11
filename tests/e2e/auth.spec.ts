// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// test / expect come from Playwright Test for E2E browser testing.
import { test, expect } from '@playwright/test';

// -------------------------------------------------------------------
// E2E Test Suite: Auth
// -------------------------------------------------------------------
// Covers the Milestone 1 auth flow: page loads, sign-in/sign-up toggle,
// and password minimum-length enforcement. Runs against the dev server.
test.describe('Auth', () => {
  // -------------------------------------------------------------------
  // Test: sign in page loads
  // -------------------------------------------------------------------
  test('sign in page loads', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('h1')).toContainText('Sign In');
  });

  // -------------------------------------------------------------------
  // Test: sign up toggle works
  // -------------------------------------------------------------------
  test('sign up toggle works', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Sign up/i }).click();
    await expect(page.locator('h1')).toContainText('Create Account');
  });

  // -------------------------------------------------------------------
  // Test: password minimum length enforced
  // -------------------------------------------------------------------
  test('password minimum length enforced', async ({ page }) => {
    await page.goto('/signup');
    await page.fill('input[type="password"]', 'short');
    await page.press('form', 'Enter');
    await expect(
      await page.locator('input[type="password"]').evaluate((el) => !el.checkValidity()),
    ).toBe(true);
  });
});
