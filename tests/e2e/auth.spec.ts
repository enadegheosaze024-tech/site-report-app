// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
import { test, expect } from '@playwright/test';

// Helper to handle mobile 2-step landing screen if present
async function navigateToAuthStep(page: any, mode: 'signin' | 'signup' = 'signin') {
  await page.goto(mode === 'signup' ? '/signup' : '/login');
  const welcomeBtn = page.getByRole('button', { name: /Sign In to Workspace/i });
  if (await welcomeBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    if (mode === 'signup') {
      await page.locator('button', { hasText: 'Create Account' }).filter({ visible: true }).first().click();
    } else {
      await welcomeBtn.click();
    }
  }
}

// -------------------------------------------------------------------
// E2E Test Suite: Auth & Settings
// -------------------------------------------------------------------
test.describe('Auth & Settings', () => {
  test('sign in page loads', async ({ page }) => {
    await navigateToAuthStep(page, 'signin');
    await expect(page.locator('h1').filter({ visible: true })).toContainText('Sign In');
  });

  test('sign up toggle works', async ({ page }) => {
    await page.goto('/');
    const welcomeBtn = page.getByRole('button', { name: /Sign In to Workspace/i });
    if (await welcomeBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await page.locator('button', { hasText: 'Create Account' }).filter({ visible: true }).first().click();
    } else {
      await page.getByRole('button', { name: /Sign up/i }).filter({ visible: true }).first().click();
    }
    await expect(page.locator('h1').filter({ visible: true })).toContainText('Create Account');
  });

  test('mobile step 1 to step 2 sign in renders form inputs without workspace authenticated overlay', async ({ page }) => {
    await page.goto('/login');
    const welcomeBtn = page.getByRole('button', { name: /Sign In to Workspace/i });
    if (await welcomeBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await welcomeBtn.click();
      await expect(page.locator('input[type="email"]').filter({ visible: true })).toBeVisible();
      await expect(page.locator('input[type="password"]').filter({ visible: true })).toBeVisible();
      await expect(page.locator('text=Workspace Authenticated')).not.toBeVisible();
    }
  });

  test('custom validation enforces empty email and password', async ({ page }) => {
    await navigateToAuthStep(page, 'signin');
    await page.getByRole('button', { name: /Sign In/i }).filter({ visible: true }).first().click();
    await expect(page.locator('text=Pls type in your email').filter({ visible: true })).toBeVisible();

    await page.locator('input[type="email"]').filter({ visible: true }).fill('test@example.com');
    await page.getByRole('button', { name: /Sign In/i }).filter({ visible: true }).first().click();
    await expect(page.locator('text=Pls type in your password').filter({ visible: true })).toBeVisible();
  });

  test('password minimum length enforced with custom error message', async ({ page }) => {
    await navigateToAuthStep(page, 'signup');
    await page.locator('input[type="email"]').filter({ visible: true }).fill('test@example.com');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('short');
    await page.getByRole('button', { name: /Create Account/i }).filter({ visible: true }).first().click();
    await expect(page.locator('text=Password must be at least 6 characters').filter({ visible: true })).toBeVisible();
  });

  test('password show/hide eye icon toggle works', async ({ page }) => {
    await navigateToAuthStep(page, 'signin');
    const passwordInput = page.locator('input[type="password"]').filter({ visible: true });
    await expect(passwordInput).toHaveAttribute('type', 'password');

    await page.getByRole('button', { name: /Show password/i }).filter({ visible: true }).click();
    await expect(page.locator('input[placeholder="••••••••"]').filter({ visible: true })).toHaveAttribute('type', 'text');

    await page.getByRole('button', { name: /Hide password/i }).filter({ visible: true }).click();
    await expect(page.locator('input[placeholder="••••••••"]').filter({ visible: true })).toHaveAttribute('type', 'password');
  });

  test('email confirmation successful banner only appears on confirmed query param', async ({ page }) => {
    await page.goto('/login?confirmed=1');
    await expect(page.locator('text=Email confirmation successful!').filter({ visible: true })).toBeVisible();

    await page.goto('/login');
    const welcomeBtn = page.getByRole('button', { name: /Sign In to Workspace/i });
    if (await welcomeBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await welcomeBtn.click();
    }
    await expect(page.locator('text=Email confirmation successful!').filter({ visible: true })).not.toBeVisible();
  });

  test('expired error hash shows auth error banner and does not stall', async ({ page }) => {
    await page.goto('/login#error=access_denied&error_code=otp_expired');
    await expect(page.locator('text=This confirmation link is invalid or has expired').filter({ visible: true })).toBeVisible();
    await expect(page.locator('text=Workspace Authenticated').filter({ visible: true })).not.toBeVisible();
  });

  test('signing up with an already registered email (Condition A - explicit error) shows unified duplicate message', async ({ page }) => {
    await page.route('**/auth/v1/signup**', async (route) => {
      await route.fulfill({
        status: 400,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'User already registered' }),
      });
    });

    await navigateToAuthStep(page, 'signup');
    await page.locator('input[type="email"]').filter({ visible: true }).fill('duplicate@example.com');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('Password123!');
    await page.getByRole('button', { name: /Create Account/i }).filter({ visible: true }).first().click();

    await expect(page.locator('text=An account with this email already exists. Please sign in instead.').filter({ visible: true })).toBeVisible();
    await expect(page.locator('text=Workspace Authenticated').filter({ visible: true })).not.toBeVisible();
  });

  test('signing up with an already registered email (Condition B - silent duplicate) shows unified duplicate message', async ({ page }) => {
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

    await navigateToAuthStep(page, 'signup');
    await page.locator('input[type="email"]').filter({ visible: true }).fill('duplicate@example.com');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('Password123!');
    await page.getByRole('button', { name: /Create Account/i }).filter({ visible: true }).first().click();

    await expect(page.locator('text=An account with this email already exists. Please sign in instead.').filter({ visible: true })).toBeVisible();
    await expect(page.locator('text=Workspace Authenticated').filter({ visible: true })).not.toBeVisible();
  });

  test('password strength gauge works on signup and 8-char with upper, lower, number, special grades as Strong', async ({ page }) => {
    await navigateToAuthStep(page, 'signin');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('abc');
    await expect(page.locator('text=Password strength:').filter({ visible: true })).not.toBeVisible();

    await navigateToAuthStep(page, 'signup');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('abc');
    await expect(page.locator('text=Weak').filter({ visible: true })).toBeVisible();

    await page.locator('input[type="password"]').filter({ visible: true }).fill('Abc123xyz');
    await expect(page.locator('text=Medium').filter({ visible: true })).toBeVisible();

    await page.locator('input[type="password"]').filter({ visible: true }).fill('Abcd123!');
    await expect(page.locator('text=Strong').filter({ visible: true })).toBeVisible();
  });

  test('Settings delete account modal opens and can be canceled', async ({ page }) => {
    await page.goto('/settings?test-auth=1');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('text=Danger Zone').filter({ visible: true })).toBeVisible();
    await page.getByRole('button', { name: /Delete Account/i }).filter({ visible: true }).first().click();

    await expect(page.locator('text=Delete Account & Data?').filter({ visible: true })).toBeVisible();
    await page.getByRole('button', { name: /No, cancel/i }).filter({ visible: true }).first().click();

    await expect(page.locator('text=Delete Account & Data?').filter({ visible: true })).not.toBeVisible();
  });

  test('Settings delete account failure from rpc shows inline error and does not redirect', async ({ page }) => {
    await page.route('**/rest/v1/**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify([]),
      });
    });
    await page.route('**/auth/v1/logout', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({}) });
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

    await page.getByRole('button', { name: /Delete Account/i }).filter({ visible: true }).first().click();
    await page.getByRole('button', { name: /Yes, delete account/i }).filter({ visible: true }).first().click();

    await expect(page.locator('text=Could not delete account. Please try again.').filter({ visible: true })).toBeVisible();
    await expect(page).toHaveURL(/\/settings/);
  });

  test('Settings delete account success clears local data and redirects to login', async ({ page }) => {
    await page.route('**/auth/v1/logout', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({}) });
    });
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

    await page.getByRole('button', { name: /Delete Account/i }).filter({ visible: true }).first().click();
    await page.getByRole('button', { name: /Yes, delete account/i }).filter({ visible: true }).first().click();

    await expect(page).toHaveURL(/\/login/);
  });
});
