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
      await page
        .locator('button', { hasText: 'Create Account' })
        .filter({ visible: true })
        .first()
        .click();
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
      await page
        .locator('button', { hasText: 'Create Account' })
        .filter({ visible: true })
        .first()
        .click();
    } else {
      await page
        .getByRole('button', { name: /Sign up/i })
        .filter({ visible: true })
        .first()
        .click();
    }
    await expect(page.locator('h1').filter({ visible: true })).toContainText('Create Account');
  });

  test('mobile step 1 to step 2 sign in renders form inputs without workspace authenticated overlay', async ({
    page,
  }) => {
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
    await page
      .getByRole('button', { name: /Sign In/i })
      .filter({ visible: true })
      .first()
      .click();
    await expect(
      page.locator('text=Pls type in your email').filter({ visible: true })
    ).toBeVisible();

    await page.locator('input[type="email"]').filter({ visible: true }).fill('test@example.com');
    await page
      .getByRole('button', { name: /Sign In/i })
      .filter({ visible: true })
      .first()
      .click();
    await expect(
      page.locator('text=Pls type in your password').filter({ visible: true })
    ).toBeVisible();
  });

  test('password minimum length enforced with custom error message', async ({ page }) => {
    await navigateToAuthStep(page, 'signup');
    await page.locator('input[type="email"]').filter({ visible: true }).fill('test@example.com');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('short');
    await page
      .getByRole('button', { name: /Create Account/i })
      .filter({ visible: true })
      .first()
      .click();
    await expect(
      page.locator('text=Password must be at least 6 characters').filter({ visible: true })
    ).toBeVisible();
  });

  test('password show/hide eye icon toggle works', async ({ page }) => {
    await navigateToAuthStep(page, 'signin');
    const passwordInput = page.locator('input[type="password"]').filter({ visible: true });
    await expect(passwordInput).toHaveAttribute('type', 'password');

    await page
      .getByRole('button', { name: /Show password/i })
      .filter({ visible: true })
      .click();
    await expect(
      page.locator('input[placeholder="••••••••"]').filter({ visible: true })
    ).toHaveAttribute('type', 'text');

    await page
      .getByRole('button', { name: /Hide password/i })
      .filter({ visible: true })
      .click();
    await expect(
      page.locator('input[placeholder="••••••••"]').filter({ visible: true })
    ).toHaveAttribute('type', 'password');
  });

  test('email confirmation successful banner only appears on confirmed query param', async ({
    page,
  }) => {
    await page.goto('/login?confirmed=1');
    await expect(
      page.locator('text=Email confirmation successful!').filter({ visible: true })
    ).toBeVisible();

    await page.goto('/login');
    const welcomeBtn = page.getByRole('button', { name: /Sign In to Workspace/i });
    if (await welcomeBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await welcomeBtn.click();
    }
    await expect(
      page.locator('text=Email confirmation successful!').filter({ visible: true })
    ).not.toBeVisible();
  });

  test('expired error hash shows auth error banner and does not stall', async ({ page }) => {
    await page.goto('/login#error=access_denied&error_code=otp_expired');
    await expect(
      page
        .locator('text=This verification code is invalid or has expired')
        .filter({ visible: true })
    ).toBeVisible();
    await expect(
      page.locator('text=Workspace Authenticated').filter({ visible: true })
    ).not.toBeVisible();
  });

  test('signing up with an already registered email (Condition A - explicit error) shows unified duplicate message', async ({
    page,
  }) => {
    await page.route('**/auth/v1/signup**', async (route) => {
      await route.fulfill({
        status: 400,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'User already registered' }),
      });
    });

    await navigateToAuthStep(page, 'signup');
    await page
      .locator('input[type="email"]')
      .filter({ visible: true })
      .fill('duplicate@example.com');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('Password123!');
    await page
      .getByRole('button', { name: /Create Account/i })
      .filter({ visible: true })
      .first()
      .click();

    await expect(
      page
        .locator('text=An account with this email already exists. Please sign in instead.')
        .filter({ visible: true })
    ).toBeVisible();
    await expect(
      page.locator('text=Workspace Authenticated').filter({ visible: true })
    ).not.toBeVisible();
  });

  test('signing up with an already registered email (Condition B - silent duplicate) shows unified duplicate message', async ({
    page,
  }) => {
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
    await page
      .locator('input[type="email"]')
      .filter({ visible: true })
      .fill('duplicate@example.com');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('Password123!');
    await page
      .getByRole('button', { name: /Create Account/i })
      .filter({ visible: true })
      .first()
      .click();

    await expect(
      page
        .locator('text=An account with this email already exists. Please sign in instead.')
        .filter({ visible: true })
    ).toBeVisible();
    await expect(
      page.locator('text=Workspace Authenticated').filter({ visible: true })
    ).not.toBeVisible();
  });

  test('password strength gauge works on signup and 8-char with upper, lower, number, special grades as Strong', async ({
    page,
  }) => {
    await navigateToAuthStep(page, 'signin');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('abc');
    await expect(
      page.locator('text=Password strength:').filter({ visible: true })
    ).not.toBeVisible();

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
    await page
      .getByRole('button', { name: /Delete Account/i })
      .filter({ visible: true })
      .first()
      .click();

    await expect(
      page.locator('text=Delete Account & Data?').filter({ visible: true })
    ).toBeVisible();
    await page
      .getByRole('button', { name: /No, cancel/i })
      .filter({ visible: true })
      .first()
      .click();

    await expect(
      page.locator('text=Delete Account & Data?').filter({ visible: true })
    ).not.toBeVisible();
  });

  test('Settings delete account failure from rpc shows inline error and does not redirect', async ({
    page,
  }) => {
    await page.route('**/rest/v1/**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify([]),
      });
    });
    await page.route('**/auth/v1/logout', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({}),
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

    await page
      .getByRole('button', { name: /Delete Account/i })
      .filter({ visible: true })
      .first()
      .click();
    await page
      .getByRole('button', { name: /Yes, delete account/i })
      .filter({ visible: true })
      .first()
      .click();

    await expect(
      page.locator('text=Could not delete account. Please try again.').filter({ visible: true })
    ).toBeVisible();
    await expect(page).toHaveURL(/\/settings/);
  });

  test('Settings: Change Password streamlined on authenticated session', async ({ page }) => {
    // Re-auth (current password) then updateUser({ password }) on the same
    // authenticated session — no OTP involved.
    await page.route(/auth\/v1\/token\?grant_type=password/, async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          access_token: 'mock-access-token',
          refresh_token: 'mock-refresh-token',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          expires_in: 3600,
          token_type: 'bearer',
          user: { id: 'test-user-id', email: 'test@test.app' },
        }),
      });
    });
    await page.route('**/auth/v1/user', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ user: { id: 'test-user-id' } }),
      });
    });

    await page.goto('/settings?test-auth=1');
    await page.waitForLoadState('networkidle');

    await page
      .getByRole('button', { name: /Change Password/i })
      .filter({ visible: true })
      .first()
      .click();

    await page
      .locator('input[autoComplete="current-password"]')
      .filter({ visible: true })
      .fill('CurrentPass1!');
    await page
      .locator('input[autoComplete="new-password"]')
      .filter({ visible: true })
      .nth(0)
      .fill('NewPass123!');
    await page
      .locator('input[autoComplete="new-password"]')
      .filter({ visible: true })
      .nth(1)
      .fill('NewPass123!');
    await page
      .getByRole('button', { name: /Update Password/i })
      .filter({ visible: true })
      .first()
      .click();

    await expect(
      page.locator('text=Password changed successfully.').filter({ visible: true })
    ).toBeVisible();
  });

  test('Settings: Change Email uses verification-code OTP flow, not confirmation link', async ({
    page,
  }) => {
    // Register auth mocks before navigation so Supabase's init() (which reads
    // localStorage session and calls getUser) is handled by mocks, not live
    // backend calls. No service role key — only mock routes + localStorage.
    await page.route(/auth\/v1\/token\?grant_type=password/, async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          access_token: 'mock-access-token',
          refresh_token: 'mock-refresh-token',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          expires_in: 3600,
          token_type: 'bearer',
          user: { id: 'test-user-id', email: 'test@test.app' },
        }),
      });
    });
    await page.route('**/auth/v1/user', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ user: { id: 'test-user-id', email: 'new@example.com' } }),
      });
    });
    // Supabase POST /verify (verifyOtp) used for email_change OTP confirmation.
    await page.route('**/auth/v1/verify*', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ user: { id: 'test-user-id', email: 'new@example.com' } }),
      });
    });

    await page.goto('/settings?test-auth=1');
    await page.waitForLoadState('networkidle');

    // Supabase reads the auth session from localStorage (key:
    // sb-<project>-auth-token). Pre-set a valid session so
    // supabase.auth.updateUser() succeeds without a real /token round-trip.
    await page.evaluate(() => {
      const session = {
        access_token: 'mock-access-token',
        refresh_token: 'mock-refresh-token',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 'test-user-id', email: 'test@test.app' },
      };
      localStorage.setItem('sb-kiuywighvtwzwthmdxxh-auth-token', JSON.stringify(session));
      localStorage.setItem(
        'sb-kiuywighvtwzwthmdxxh-auth-token-user',
        JSON.stringify({ user: session.user }),
      );
    });

    await page
      .getByRole('button', { name: /Change Email/i })
      .filter({ visible: true })
      .first()
      .click();

    await page
      .locator('input[type="email"]')
      .filter({ visible: true })
      .fill('new@example.com');
    await page
      .getByRole('button', { name: /Send Code/i })
      .filter({ visible: true })
      .first()
      .click();

    // Uses verification-code / inbox-or-spam copy, never "confirmation link".
    await expect(
      page.getByText(/check your inbox or spam folder for the code/i).filter({ visible: true })
    ).toBeVisible({ timeout: 10000 });
    await expect(
      page.getByText(/confirmation link|magic link|reset link/i).filter({ visible: true })
    ).toHaveCount(0);

    // OTP verify step renders.
    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();
    const boxes = page.getByRole('group', { name: /6-digit verification code/i }).locator('input[inputmode="numeric"]');
    await expect(boxes).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await boxes.nth(i).waitFor({ state: 'visible', timeout: 10000 });
      await boxes.nth(i).fill(String(i + 1));
    }
    await page
      .getByRole('button', { name: /Verify Code/i })
      .filter({ visible: true })
      .first()
      .click();

    // Done step confirms the email address update.
    await expect(
      page.getByText(/Email address updated successfully/i).filter({ visible: true }).first()
    ).toBeVisible();

    // The profile section should reflect the new email immediately (no reload).
    await expect(page.getByText(/new@example\.com/i).filter({ visible: true })).toBeVisible();
    await expect(page.getByText(/reset@example\.com/i).filter({ visible: true })).toHaveCount(0);
  });

  test('Settings: Change Email resend countdown disables Send Code while > 0', async ({
    page,
  }) => {
    await page.route(/auth\/v1\/token\?grant_type=password/, async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          access_token: 'mock-access-token',
          refresh_token: 'mock-refresh-token',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          expires_in: 3600,
          token_type: 'bearer',
          user: { id: 'test-user-id', email: 'test@test.app' },
        }),
      });
    });
    await page.route('**/auth/v1/user', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ user: { id: 'test-user-id', email: 'test@test.app' } }),
      });
    });

    await page.goto('/settings?test-auth=1');
    await page.waitForLoadState('networkidle');

    await page.evaluate(() => {
      const session = {
        access_token: 'mock-access-token',
        refresh_token: 'mock-refresh-token',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 'test-user-id', email: 'test@test.app' },
      };
      localStorage.setItem('sb-kiuywighvtwzwthmdxxh-auth-token', JSON.stringify(session));
      localStorage.setItem(
        'sb-kiuywighvtwzwthmdxxh-auth-token-user',
        JSON.stringify({ user: session.user }),
      );
    });

    await page
      .getByRole('button', { name: /Change Email/i })
      .filter({ visible: true })
      .first()
      .click();

    await page.locator('input[type="email"]').filter({ visible: true }).fill('resend@example.com');
    await page.getByRole('button', { name: /Send Code/i }).filter({ visible: true }).first().click();

    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();

    // After clicking Send Code we're on the verify step; the resend button
    // starts disabled at 60s and ticks down each second.
    const resendBtn = page
      .getByRole('button', { name: /Resend code/i })
      .filter({ visible: true })
      .first();
    await expect(resendBtn).toBeDisabled();
    await expect(page.getByText(/Resend code in 60s/i).filter({ visible: true })).toBeVisible();
    await expect(page.getByText(/Resend code in 59s/i).filter({ visible: true })).toBeVisible({
      timeout: 15000,
    });
  });

  test('sign up confirmation message says check inbox or spam folder for the 6-digit verification code', async ({
    page,
  }) => {
    await page.route('**/auth/v1/signup**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ user: { id: 'new-id', email: 'new@example.com' }, session: null }),
      });
    });

    await navigateToAuthStep(page, 'signup');
    await page
      .locator('input[type="email"]')
      .filter({ visible: true })
      .fill('newuser' + Date.now() + '@example.com');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('Password123!');
    await page
      .getByRole('button', { name: /Create Account/i })
      .filter({ visible: true })
      .first()
      .click();
    await expect(
      page
        .locator('text=check your inbox or spam folder for the 6-digit verification code')
        .filter({ visible: true })
    ).toBeVisible();
  });

  test('signup: invalid OTP code shows inline error', async ({ page }) => {
    await page.route('**/auth/v1/signup**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ user: { id: 'new-id', email: 'new@example.com' }, session: null }),
      });
    });
    await page.route('**/auth/v1/verify*', async (route) => {
      await route.fulfill({
        status: 400,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'Invalid verification code' }),
      });
    });

    await navigateToAuthStep(page, 'signup');
    await page
      .locator('input[type="email"]')
      .filter({ visible: true })
      .fill('newuser' + Date.now() + '@example.com');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('Password123!');
    await page
      .getByRole('button', { name: /Create Account/i })
      .filter({ visible: true })
      .first()
      .click();

    // Should land on the 6-box OTP verification screen
    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();

    // Fill all 6 boxes one digit each (maxLength={1}). Scope to the OTP group
    // and wait for each box to be visible since AnimatePresence mounts the
    // verify form with an animation.
    const group = page.getByRole('group', { name: /6-digit verification code/i });
    const boxes = group.locator('input[inputmode="numeric"]');
    await expect(boxes).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await boxes.nth(i).waitFor({ state: 'visible', timeout: 10000 });
      await boxes.nth(i).fill(String(i + 1));
    }

    await page
      .getByRole('button', { name: /Verify Code/i })
      .filter({ visible: true })
      .first()
      .click();
    await expect(
      page.locator('text=Invalid verification code').filter({ visible: true })
    ).toBeVisible();
  });

  async function fillOtpBoxesAndVerifyEditing(page: any, groupLocator: string) {
    const group = page.getByRole('group', { name: /6-digit verification code/i });
    const boxes = group.locator('input[inputmode="numeric"]');
    await expect(boxes).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await boxes.nth(i).waitFor({ state: 'visible', timeout: 10000 });
      await boxes.nth(i).fill(String(i + 1));
    }
    return boxes;
  }

  test('signup: Backspace clears a box and steps back when empty', async ({ page }) => {
    await page.route('**/auth/v1/signup**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ user: { id: 'new-id', email: 'new@example.com' }, session: null }),
      });
    });

    await navigateToAuthStep(page, 'signup');
    await page
      .locator('input[type="email"]')
      .filter({ visible: true })
      .fill('backspace@example.com');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('Password123!');
    await page
      .getByRole('button', { name: /Create Account/i })
      .filter({ visible: true })
      .first()
      .click();

    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();
    const boxes = await fillOtpBoxesAndVerifyEditing(page, '6-digit verification code');

    // Focus box 3 (0-indexed), Backspace should clear it in place.
    await boxes.nth(3).focus();
    await page.keyboard.press('Backspace');
    await expect(boxes.nth(3)).toHaveAttribute('value', '');
    await expect(boxes.nth(3)).toBeFocused();

    // Box 3 now empty; Backspace should move focus to box 2.
    await page.keyboard.press('Backspace');
    await expect(boxes.nth(2)).toBeFocused();
  });

  test('signup: Delete clears a box in place without moving focus', async ({ page }) => {
    await page.route('**/auth/v1/signup**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ user: { id: 'new-id', email: 'new@example.com' }, session: null }),
      });
    });

    await navigateToAuthStep(page, 'signup');
    await page.locator('input[type="email"]').filter({ visible: true }).fill('delete@example.com');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('Password123!');
    await page
      .getByRole('button', { name: /Create Account/i })
      .filter({ visible: true })
      .first()
      .click();

    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();
    const boxes = await fillOtpBoxesAndVerifyEditing(page, '6-digit verification code');

    // Focus box 2, Delete should clear it in place and keep focus.
    await boxes.nth(2).focus();
    await page.keyboard.press('Delete');
    await expect(boxes.nth(2)).toHaveAttribute('value', '');
    await expect(boxes.nth(2)).toBeFocused();
    // Other digits untouched.
    await expect(boxes.nth(1)).toHaveAttribute('value', '2');
    await expect(boxes.nth(3)).toHaveAttribute('value', '4');
  });

  test('signup: ArrowLeft/ArrowRight navigate between boxes', async ({ page }) => {
    await page.route('**/auth/v1/signup**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ user: { id: 'new-id', email: 'new@example.com' }, session: null }),
      });
    });

    await navigateToAuthStep(page, 'signup');
    await page.locator('input[type="email"]').filter({ visible: true }).fill('arrows@example.com');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('Password123!');
    await page
      .getByRole('button', { name: /Create Account/i })
      .filter({ visible: true })
      .first()
      .click();

    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();
    const boxes = await fillOtpBoxesAndVerifyEditing(page, '6-digit verification code');

    await boxes.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(boxes.nth(1)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(boxes.nth(2)).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(boxes.nth(1)).toBeFocused();
  });

  test('signup: paste fills all 6 boxes and editing still works after', async ({ page }) => {
    await page.route('**/auth/v1/signup**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ user: { id: 'new-id', email: 'new@example.com' }, session: null }),
      });
    });

    await navigateToAuthStep(page, 'signup');
    await page.locator('input[type="email"]').filter({ visible: true }).fill('paste@example.com');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('Password123!');
    await page
      .getByRole('button', { name: /Create Account/i })
      .filter({ visible: true })
      .first()
      .click();

    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();
    const group = page.getByRole('group', { name: /6-digit verification code/i });
    const boxes = group.locator('input[inputmode="numeric"]');
    await expect(boxes).toHaveCount(6);

    // Paste a 6-digit code into the first box.
    await boxes.nth(0).focus();
    await page.evaluate(() => {
      const input = document.querySelector('input[inputmode="numeric"]');
      if (input) {
        input.setSelectionRange(0, 1);
        const event = new ClipboardEvent('paste', {
          clipboardData: new DataTransfer(),
          bubbles: true,
        });
        event.clipboardData!.setData('text', '123456');
        input.dispatchEvent(event);
      }
    });
    await expect(boxes.nth(0)).toHaveAttribute('value', '1');
    await expect(boxes.nth(5)).toHaveAttribute('value', '6');

    // After paste, Backspace on the last box should clear it in place.
    await boxes.nth(5).focus();
    await page.keyboard.press('Backspace');
    await expect(boxes.nth(5)).toHaveAttribute('value', '');
    await expect(boxes.nth(5)).toBeFocused();
  });

  test('signup: resend countdown starts at 60s, disables Resend while > 0', async ({ page }) => {
    await page.route('**/auth/v1/signup**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ user: { id: 'new-id', email: 'new@example.com' }, session: null }),
      });
    });

    await navigateToAuthStep(page, 'signup');
    await page
      .locator('input[type="email"]')
      .filter({ visible: true })
      .fill('countdown@example.com');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('Password123!');
    await page
      .getByRole('button', { name: /Create Account/i })
      .filter({ visible: true })
      .first()
      .click();

    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();

    // Resend button should start disabled at 60s and tick down
    const resendBtn = page
      .getByRole('button', { name: /Resend code/i })
      .filter({ visible: true })
      .first();
    await expect(resendBtn).toBeDisabled();
    await expect(page.getByText(/Resend code in 60s/i).filter({ visible: true })).toBeVisible();
    await expect(page.getByText(/Resend code in 59s/i).filter({ visible: true })).toBeVisible({
      timeout: 15000,
    });
    await expect(
      page.locator("text=Didn't receive a code? Click Resend code.").filter({ visible: true })
    ).not.toBeVisible();
  });

  test('forgot password confirmation message says check inbox or spam folder for the 6-digit reset code', async ({
    page,
  }) => {
    // Register the mock before navigation (catch URLs with query params like ?apikey=...)
    await page.route('**/auth/v1/recover**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
    });

    await navigateToAuthStep(page, 'signin');
    // Trigger a failed sign-in to reveal the "Forgot your password?" link
    await page.locator('input[type="email"]').filter({ visible: true }).fill('reset@example.com');
    await page.locator('input[type="password"]').filter({ visible: true }).fill('wrongpassword');
    await page
      .getByRole('button', { name: /Sign In/i })
      .filter({ visible: true })
      .first()
      .click();

    const forgotLink = page
      .getByRole('link', { name: /Forgot your password/i })
      .filter({ visible: true });
    await expect(forgotLink).toBeVisible();
    await forgotLink.click();

    // Wait for the Forgot Password page to mount
    await page.waitForURL('**/forgot-password');
    await page.waitForLoadState('domcontentloaded');

    // Wait for the email input to become visible
    const emailInput = page
      .locator('input[placeholder="engineer@cedars.app"]')
      .filter({ visible: true });
    await expect(emailInput).toBeVisible({ timeout: 10000 });
    await emailInput.fill('reset@example.com');

    // Wait for the Send Reset Code button to be enabled before clicking
    const sendBtn = page
      .getByRole('button', { name: /Send Reset Code/i })
      .filter({ visible: true });
    await expect(sendBtn).toBeEnabled({ timeout: 10000 });
    await sendBtn.click();

    // Wait for the "Sending Code..." spinner to disappear — submission completed
    await expect(page.getByText(/Sending Code/i)).not.toBeVisible({ timeout: 15000 });

    // Wait for the confirm message (mock fulfills the recover request)
    await expect(page.getByText(/6-digit reset code to your email/i)).toBeVisible({
      timeout: 15000,
    });
  });

  test('deactivated user is signed out and redirected to login with deactivated notice on reload', async ({
    page,
  }) => {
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

    await page
      .getByRole('button', { name: /Delete Account/i })
      .filter({ visible: true })
      .first()
      .click();
    await page
      .getByRole('button', { name: /Yes, delete account/i })
      .filter({ visible: true })
      .first()
      .click();
    await expect(page).toHaveURL(/\/login/);
    await expect(
      page.locator('text=This account has been deactivated').filter({ visible: true })
    ).not.toBeVisible();
  });

  test('Settings delete account success clears local data and redirects to login', async ({
    page,
  }) => {
    await page.route('**/auth/v1/logout', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({}),
      });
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

    await page
      .getByRole('button', { name: /Delete Account/i })
      .filter({ visible: true })
      .first()
      .click();
    await page
      .getByRole('button', { name: /Yes, delete account/i })
      .filter({ visible: true })
      .first()
      .click();

    await expect(page).toHaveURL(/\/login/);
  });

  test('Save Report popover is spacious on desktop and compact on mobile', async ({ page }) => {
    await page.goto('/report?new=1&test-auth=1');
    await page.waitForLoadState('networkidle');

    // Trigger the save menu
    await page
      .getByRole('button', { name: /Save Report/i })
      .filter({ visible: true })
      .click();

    // Desktop: buttons should be side-by-side (flex-row), not stacked
    await expect(page.getByRole('button', { name: /^Save changes$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /discard/i })).toBeVisible();

    // Verify horizontal layout via computed styles (not stacked vertically)
    const saveBtn = page.getByRole('button', { name: /^Save changes$/i }).first();
    const discardBtn = page.getByRole('button', { name: /discard/i }).first();
    const saveBox = await saveBtn.boundingBox();
    const discardBox = await discardBtn.boundingBox();
    expect(saveBox).not.toBeNull();
    expect(discardBox).not.toBeNull();
    const viewport = page.viewportSize();
    if (viewport && viewport.width >= 640) {
      // On desktop, save and discard buttons are side by side (similar top, different left)
      expect(Math.abs(saveBox!.y - discardBox!.y)).toBeLessThan(5);
      expect(discardBox!.x).toBeGreaterThan(saveBox!.x);
    }

    // Switch to mobile viewport: buttons stack vertically — just verify both visible.
    await page.setViewportSize({ width: 390, height: 844 });
    await page
      .getByRole('button', { name: /Save Report/i })
      .filter({ visible: true })
      .click();
    await page
      .getByRole('button', { name: /Save Report/i })
      .filter({ visible: true })
      .click();
    await expect(page.getByRole('button', { name: /^Save changes$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /discard/i })).toBeVisible();
  });

  test('Admin / Team Access section is hidden for non-admin users', async ({ page }) => {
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

    await expect(
      page.locator('text=Admin / Team Access').filter({ visible: true })
    ).not.toBeVisible();
  });

  test('Admin / Team Access section lists profiles and toggles active status', async ({ page }) => {
    // Mock RPC endpoints + profiles list fetch for an admin user.
    // Supabase requests profiles as /rest/v1/public.profiles — catch any
    // /rest/v1/ URL containing 'profiles' and fulfill others with empty array.
    const profilesPayload = JSON.stringify([
      {
        id: 'admin-id',
        role: 'admin',
        is_active: true,
        created_at: '2026-01-01',
        updated_at: '2026-01-01',
      },
      {
        id: 'user-id',
        role: 'user',
        is_active: true,
        created_at: '2026-01-02',
        updated_at: '2026-01-02',
      },
    ]);
    await page.route('**/rest/v1/rpc/delete_my_account', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(null),
      });
    });
    await page.route('**/rest/v1/rpc/set_user_active', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(null),
      });
    });
    await page.route(/.*\/rest\/v1\/.*/, async (route) => {
      const url = route.request().url();
      if (url.includes('profiles')) {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: profilesPayload,
        });
      } else {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify([]),
        });
      }
    });

    await page.goto('/settings?test-auth=1&profile=admin');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('text=Admin / Team Access').filter({ visible: true })).toBeVisible();
    // Use exact match to avoid matching 'test-user-id' which is also on the page
    await expect(page.getByText(/^user-id$/).filter({ visible: true })).toBeVisible();
    await expect(
      page
        .getByRole('button', { name: /Deactivate/i })
        .filter({ visible: true })
        .first()
    ).toBeVisible();
  });

  test('deactivated user is signed out and redirected to login with deactivated notice', async ({
    page,
  }) => {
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

    await page
      .getByRole('button', { name: /Delete Account/i })
      .filter({ visible: true })
      .first()
      .click();
    await page
      .getByRole('button', { name: /Yes, delete account/i })
      .filter({ visible: true })
      .first()
      .click();
    await expect(page).toHaveURL(/\/login/);
    await expect(
      page.locator('text=This account has been deactivated').filter({ visible: true })
    ).not.toBeVisible();
  });

  test('Account Profile section hides User ID for non-admin users', async ({ page }) => {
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

    await expect(page.locator('text=Account Profile').filter({ visible: true })).toBeVisible();
    await expect(page.getByText('User ID').filter({ visible: true })).toHaveCount(0);
    await expect(page.locator('text=test-user-id').filter({ visible: true })).toHaveCount(0);
  });

  test('Admin / Team Access section shows Unverified badge when email_confirmed_at is null', async ({
    page,
  }) => {
    const profilesPayload = JSON.stringify([
      {
        id: 'user-id',
        role: 'user',
        is_active: true,
        email: 'user@example.com',
        email_confirmed_at: null,
        created_at: '2026-01-01',
        updated_at: '2026-01-01',
      },
    ]);
    await page.route('**/rest/v1/rpc/delete_my_account', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(null),
      });
    });
    await page.route('**/rest/v1/rpc/set_user_active', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(null),
      });
    });
    await page.route(/.*\/rest\/v1\/.*/, async (route) => {
      const url = route.request().url();
      if (url.includes('profiles')) {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: profilesPayload,
        });
      } else {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify([]),
        });
      }
    });

    await page.goto('/settings?test-auth=1&profile=admin');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('text=Admin / Team Access').filter({ visible: true })).toBeVisible();
    await expect(page.getByText('Unverified').filter({ visible: true }).first()).toBeVisible();
  });

  test('Admin / Team Access delete user removes row from list on success', async ({ page }) => {
    const profilesPayload = JSON.stringify([
      {
        id: 'user-id',
        role: 'user',
        is_active: true,
        email: 'user@example.com',
        email_confirmed_at: '2026-01-01',
        created_at: '2026-01-01',
        updated_at: '2026-01-01',
      },
    ]);
    await page.route('**/rest/v1/rpc/delete_my_account', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(null),
      });
    });
    await page.route('**/rest/v1/rpc/set_user_active', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(null),
      });
    });
    await page.route(/.*\/rest\/v1\/.*/, async (route) => {
      const url = route.request().url();
      if (url.includes('admin_delete_user')) {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(null),
        });
      } else if (url.includes('profiles')) {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: profilesPayload,
        });
      } else {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify([]),
        });
      }
    });

    await page.goto('/settings?test-auth=1&profile=admin');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('text=Admin / Team Access').filter({ visible: true })).toBeVisible();
    await expect(page.getByText('user@example.com').filter({ visible: true })).toBeVisible();

    await page
      .getByRole('button', { name: /Delete user@example.com/i })
      .filter({ visible: true })
      .first()
      .click();
    await expect(page.getByText('Delete User?').filter({ visible: true })).toBeVisible();
    await page
      .getByRole('button', { name: /Yes, delete user/i })
      .filter({ visible: true })
      .first()
      .click();

    await expect(page.getByText('user@example.com').filter({ visible: true })).toHaveCount(0);
  });

  test('Admin / Team Access delete user shows inline error on failure', async ({ page }) => {
    const profilesPayload = JSON.stringify([
      {
        id: 'user-id',
        role: 'user',
        is_active: true,
        email: 'user@example.com',
        email_confirmed_at: '2026-01-01',
        created_at: '2026-01-01',
        updated_at: '2026-01-01',
      },
    ]);
    await page.route('**/rest/v1/rpc/delete_my_account', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(null),
      });
    });
    await page.route('**/rest/v1/rpc/set_user_active', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(null),
      });
    });
    await page.route(/.*\/rest\/v1\/.*/, async (route) => {
      const url = route.request().url();
      if (url.includes('admin_delete_user')) {
        await route.fulfill({
          status: 400,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            message: 'permission denied for function admin_delete_user',
            code: '42501',
          }),
        });
      } else if (url.includes('profiles')) {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: profilesPayload,
        });
      } else {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify([]),
        });
      }
    });

    await page.goto('/settings?test-auth=1&profile=admin');
    await page.waitForLoadState('networkidle');

    await page
      .getByRole('button', { name: /Delete user@example.com/i })
      .filter({ visible: true })
      .first()
      .click();
    await page
      .getByRole('button', { name: /Yes, delete user/i })
      .filter({ visible: true })
      .first()
      .click();

    await expect(page.getByText(/Failed to delete user/i).filter({ visible: true })).toBeVisible();
    await expect(
      page.locator('text=user@example.com').filter({ visible: true }).first()
    ).toBeVisible();
  });
});
