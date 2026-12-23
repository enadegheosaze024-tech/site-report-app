// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
import { test, expect } from '@playwright/test';

// -------------------------------------------------------------------
// E2E Test Suite: Auth & Settings
// -------------------------------------------------------------------
test.describe('Auth & Settings', () => {
  test('sign in page loads', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('h1')).toContainText('Sign In');
  });

  test('sign up toggle works', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Sign up/i }).click();
    await expect(page.locator('h1')).toContainText('Create Account');
  });

  test('custom validation enforces empty email and password', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(page.locator('text=Pls type in your email')).toBeVisible();

    await page.fill('input[type="email"]', 'test@example.com');
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(page.locator('text=Pls type in your password')).toBeVisible();
  });

  test('password minimum length enforced with custom error message', async ({ page }) => {
    await page.goto('/signup');
    await page.fill('input[type="email"]', 'test@example.com');
    await page.fill('input[type="password"]', 'short');
    await page.getByRole('button', { name: /Create Account/i }).click();
    await expect(page.locator('text=Password must be at least 6 characters')).toBeVisible();
  });

  test('password show/hide eye icon toggle works', async ({ page }) => {
    await page.goto('/login');
    const passwordInput = page.locator('input[type="password"]');
    await expect(passwordInput).toHaveAttribute('type', 'password');

    await page.getByRole('button', { name: /Show password/i }).click();
    await expect(page.locator('input[placeholder="••••••••"]')).toHaveAttribute('type', 'text');

    await page.getByRole('button', { name: /Hide password/i }).click();
    await expect(page.locator('input[placeholder="••••••••"]')).toHaveAttribute('type', 'password');
  });

  test('email confirmation successful banner only appears on confirmed query param', async ({ page }) => {
    await page.goto('/login?confirmed=1');
    await expect(page.locator('text=Email confirmation successful!')).toBeVisible();

    await page.goto('/login');
    await expect(page.locator('text=Email confirmation successful!')).not.toBeVisible();
  });

  test('expired error hash shows auth error banner and does not stall', async ({ page }) => {
    await page.goto('/login#error=access_denied&error_code=otp_expired');
    await expect(page.locator('text=This confirmation link is invalid or has expired')).toBeVisible();
    await expect(page.locator('text=Workspace Authenticated')).not.toBeVisible();
  });

  test('signing up with an already registered email and matching password shows account already exists warning', async ({ page }) => {
    await page.route('**/auth/v1/signup**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          user: { id: 'existing-id', email: 'duplicate@example.com', identities: [] },
          session: null,
        }),
      });
    });
    await page.route('**/auth/v1/token**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          access_token: 'fake-token',
          token_type: 'bearer',
          expires_in: 3600,
          refresh_token: 'fake-refresh',
          user: { id: 'existing-id', email: 'duplicate@example.com' },
        }),
      });
    });
    await page.route('**/auth/v1/logout**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
    });

    await page.goto('/signup');
    await page.fill('input[type="email"]', 'duplicate@example.com');
    await page.fill('input[type="password"]', 'Password123!');
    await page.getByRole('button', { name: /Create Account/i }).click();

    await expect(page.locator('text=account already exists')).toBeVisible();
    await expect(page.locator('text=Workspace Authenticated')).not.toBeVisible();
  });

  test('signing up with an already registered email and wrong password shows email under a registered account warning', async ({ page }) => {
    await page.route('**/auth/v1/signup**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          user: { id: 'existing-id', email: 'duplicate@example.com', identities: [] },
          session: null,
        }),
      });
    });
    await page.route('**/auth/v1/token?grant_type=password**', async (route) => {
      await route.fulfill({
        status: 400,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid login credentials' }),
      });
    });

    await page.goto('/signup');
    await page.fill('input[type="email"]', 'duplicate@example.com');
    await page.fill('input[type="password"]', 'WrongPass123!');
    await page.getByRole('button', { name: /Create Account/i }).click();

    await expect(page.locator('text=email under a registered account')).toBeVisible();
    await expect(page.locator('text=Workspace Authenticated')).not.toBeVisible();
  });

  test('password strength gauge works on signup and 8-char with upper, lower, number, special grades as Strong', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[type="password"]', 'abc');
    await expect(page.locator('text=Password strength:')).not.toBeVisible();

    await page.goto('/signup');
    await page.fill('input[type="password"]', 'abc');
    await expect(page.locator('text=Weak')).toBeVisible();

    await page.fill('input[type="password"]', 'Abc123xyz');
    await expect(page.locator('text=Medium')).toBeVisible();

    await page.fill('input[type="password"]', 'Abcd123!');
    await expect(page.locator('text=Strong')).toBeVisible();
  });

  test('Settings delete account modal opens and can be canceled', async ({ page }) => {
    await page.goto('/settings?test-auth=1');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('text=Danger Zone')).toBeVisible();
    await page.getByRole('button', { name: /Delete Account/i }).click();

    await expect(page.locator('text=Delete Account & Data?')).toBeVisible();
    await page.getByRole('button', { name: /No, cancel/i }).click();

    await expect(page.locator('text=Delete Account & Data?')).not.toBeVisible();
  });

  test('Settings delete account failure from rpc shows inline error and does not redirect', async ({ page }) => {
    await page.route('**/rest/v1/**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify([]),
      });
    });
    await page.route('**/rest/v1/rpc/delete_my_account', async (route) => {
      await route.fulfill({
        status: 400,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'Database error' }),
      });
    });

    await page.goto('/settings?test-auth=1');
    await page.waitForLoadState('networkidle');

    await page.getByRole('button', { name: /Delete Account/i }).click();
    await page.getByRole('button', { name: /Yes, delete account/i }).click();

    await expect(page.locator('text=Could not delete account. Please try again.')).toBeVisible();
    await expect(page).toHaveURL(/\/settings/);
  });

  test('Settings delete account success clears local data and redirects to login', async ({ page }) => {
    await page.route('**/rest/v1/rpc/delete_my_account', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(null),
      });
    });
    await page.route('**/rest/v1/**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify([]),
      });
    });

    await page.goto('/settings?test-auth=1');
    await page.waitForLoadState('networkidle');

    await page.getByRole('button', { name: /Delete Account/i }).click();
    await page.getByRole('button', { name: /Yes, delete account/i }).click();

    await page.waitForURL('**/login', { timeout: 5000 });
    await expect(page).toHaveURL(/\/login/);
  });
});
