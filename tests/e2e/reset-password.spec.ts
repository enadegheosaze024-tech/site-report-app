import { test, expect } from '@playwright/test';

test.describe('Reset Password Flow', () => {
  test('request reset code step shows email input and sends code', async ({ page }) => {
    await page.route('**/auth/v1/recover**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
    });

    await page.goto('/reset-password');
    await expect(page.getByRole('heading', { name: /Reset Password/i })).toBeVisible();

    await page
      .locator('input[placeholder="engineer@cedars.app"]')
      .filter({ visible: true })
      .fill('reset@example.com');

    await page
      .getByRole('button', { name: /Send Reset Code/i })
      .filter({ visible: true })
      .click();
    await expect(
      page.getByText(/6-digit reset code to your email/i).filter({ visible: true })
    ).toBeVisible();
  });

  test('invalid OTP code shows inline error on verify step', async ({ page }) => {
    await page.route('**/auth/v1/recover**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
    });

    await page.route('**/auth/v1/verify*', async (route) => {
      await route.fulfill({
        status: 400,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'Invalid verification code' }),
      });
    });

    await page.goto('/reset-password');
    await page
      .locator('input[placeholder="engineer@cedars.app"]')
      .filter({ visible: true })
      .fill('reset@example.com');
    await page
      .getByRole('button', { name: /Send Reset Code/i })
      .filter({ visible: true })
      .click();

    // Should land on the 6-box OTP verification screen
    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();

    // Type a 6-digit code into all boxes (each box maxLength={1}). Scope to
    // the OTP group and wait for each box to be visible since AnimatePresence
    // mounts the verify form with an animation.
    const group = page.getByRole('group', { name: /6-digit verification code/i });
    const boxes = group.locator('input[inputmode="numeric"]');
    await expect(boxes).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await boxes.nth(i).waitFor({ state: 'visible', timeout: 10000 });
      await boxes.nth(i).fill(String(i));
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

  test('resend code shows cooldown countdown', async ({ page }) => {
    await page.route('**/auth/v1/recover**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
    });

    await page.goto('/reset-password');
    await page
      .locator('input[placeholder="engineer@cedars.app"]')
      .filter({ visible: true })
      .fill('reset@example.com');
    await page
      .getByRole('button', { name: /Send Reset Code/i })
      .filter({ visible: true })
      .click();

    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();
    await expect(
      page.getByText(/6-digit reset code to your email/i).filter({ visible: true })
    ).toBeVisible();

    const resendBtn = page
      .getByRole('button', { name: /Resend/i })
      .filter({ visible: true })
      .first();
    await expect(resendBtn).toBeDisabled();
    await expect(page.getByText(/Resend in/i).filter({ visible: true })).toBeVisible();
  });

  test('reset countdown starts at 60s and disables Resend while > 0', async ({ page }) => {
    await page.route('**/auth/v1/recover**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
    });

    await page.goto('/reset-password');
    await page
      .locator('input[placeholder="engineer@cedars.app"]')
      .filter({ visible: true })
      .fill('reset@example.com');
    await page
      .getByRole('button', { name: /Send Reset Code/i })
      .filter({ visible: true })
      .click();

    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();

    const resendBtn = page
      .getByRole('button', { name: /Resend/i })
      .filter({ visible: true })
      .first();
    await expect(resendBtn).toBeDisabled();
    await expect(page.getByText(/Resend in 60s/i).filter({ visible: true })).toBeVisible();
    await expect(page.getByText(/Resend in 59s/i).filter({ visible: true })).toBeVisible({
      timeout: 15000,
    });
    await expect(
      page.locator("text=Didn't receive a code? Click Resend code.").filter({ visible: true })
    ).not.toBeVisible();
  });

  async function fillOtpBoxes(page: any) {
    const group = page.getByRole('group', { name: /6-digit verification code/i });
    const boxes = group.locator('input[inputmode="numeric"]');
    await expect(boxes).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await boxes.nth(i).waitFor({ state: 'visible', timeout: 10000 });
      await boxes.nth(i).fill(String(i + 1));
    }
    return boxes;
  }

  test('reset: Backspace clears a box and steps back when empty', async ({ page }) => {
    await page.route('**/auth/v1/recover**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
    });

    await page.route('**/auth/v1/verify*', async (route) => {
      await route.fulfill({
        status: 400,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'Invalid verification code' }),
      });
    });

    await page.goto('/reset-password');
    await page
      .locator('input[placeholder="engineer@cedars.app"]')
      .filter({ visible: true })
      .fill('reset@example.com');
    await page
      .getByRole('button', { name: /Send Reset Code/i })
      .filter({ visible: true })
      .click();

    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();
    const boxes = await fillOtpBoxes(page);

    // Focus box 3, Backspace should clear it in place.
    await boxes.nth(3).focus();
    await page.keyboard.press('Backspace');
    await expect(boxes.nth(3)).toHaveAttribute('value', '');
    await expect(boxes.nth(3)).toBeFocused();

    // Box 3 now empty; Backspace should move focus to box 2.
    await page.keyboard.press('Backspace');
    await expect(boxes.nth(2)).toBeFocused();
  });

  test('reset: Delete clears a box in place without moving focus', async ({ page }) => {
    await page.route('**/auth/v1/recover**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
    });

    await page.route('**/auth/v1/verify*', async (route) => {
      await route.fulfill({
        status: 400,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'Invalid verification code' }),
      });
    });

    await page.goto('/reset-password');
    await page
      .locator('input[placeholder="engineer@cedars.app"]')
      .filter({ visible: true })
      .fill('reset@example.com');
    await page
      .getByRole('button', { name: /Send Reset Code/i })
      .filter({ visible: true })
      .click();

    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();
    const boxes = await fillOtpBoxes(page);

    // Focus box 2, Delete should clear it in place and keep focus.
    await boxes.nth(2).focus();
    await page.keyboard.press('Delete');
    await expect(boxes.nth(2)).toHaveAttribute('value', '');
    await expect(boxes.nth(2)).toBeFocused();
    // Other digits untouched.
    await expect(boxes.nth(1)).toHaveAttribute('value', '2');
    await expect(boxes.nth(3)).toHaveAttribute('value', '4');
  });

  test('reset: ArrowLeft/ArrowRight navigate between boxes', async ({ page }) => {
    await page.route('**/auth/v1/recover**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
    });

    await page.goto('/reset-password');
    await page
      .locator('input[placeholder="engineer@cedars.app"]')
      .filter({ visible: true })
      .fill('reset@example.com');
    await page
      .getByRole('button', { name: /Send Reset Code/i })
      .filter({ visible: true })
      .click();

    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();
    const boxes = await fillOtpBoxes(page);

    await boxes.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(boxes.nth(1)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(boxes.nth(2)).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(boxes.nth(1)).toBeFocused();
  });

  async function completeResetOtp(page: any) {
    await page.route('**/auth/v1/recover**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
    });

    await page.route('**/auth/v1/verify*', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
    });

    await page.goto('/reset-password');
    await page
      .locator('input[placeholder="engineer@cedars.app"]')
      .filter({ visible: true })
      .fill('reset@example.com');
    await page
      .getByRole('button', { name: /Send Reset Code/i })
      .filter({ visible: true })
      .click();

    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();
    const boxes = page
      .getByRole('group', { name: /6-digit verification code/i })
      .locator('input[inputmode="numeric"]');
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
  }

  test('reset: successful OTP verification stays on new-password form (desktop)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await completeResetOtp(page);

    // Must land on and stay on the new-password form, not bounce back to
    // email entry or redirect away.
    await expect(
      page.getByRole('heading', { name: /Set New Password/i }).filter({ visible: true })
    ).toBeVisible();
    await expect(page.locator('input[autoComplete="new-password"]')).toHaveCount(2);
    await expect(page.getByText(/Please enter your secure new password below./i)).toBeVisible();
    await expect(page.locator('text=Work Email')).not.toBeVisible();
    await expect(page.getByRole('heading', { name: /Reset Password/i })).not.toBeVisible();
  });

  test('reset: successful OTP verification stays on new-password form (mobile)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await completeResetOtp(page);

    // Must land on and stay on the new-password form on mobile too.
    await expect(
      page.getByRole('heading', { name: /Set New Password/i }).filter({ visible: true })
    ).toBeVisible();
    await expect(page.locator('input[autoComplete="new-password"]')).toHaveCount(2);
    await expect(page.getByText(/Please enter your secure new password below./i)).toBeVisible();
    await expect(page.locator('text=Work Email')).not.toBeVisible();
    await expect(page.getByRole('heading', { name: /Reset Password/i })).not.toBeVisible();
  });

  test('reset: Return to Sign In signs out and lands on /login, not the report form', async ({
    page,
  }) => {
    await page.route('**/auth/v1/recover**', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
    });
    await page.route('**/auth/v1/verify*', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
    });
    await page.route('**/auth/v1/logout', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
    });

    await page.goto('/reset-password');
    await page
      .locator('input[placeholder="engineer@cedars.app"]')
      .filter({ visible: true })
      .fill('reset@example.com');
    await page
      .getByRole('button', { name: /Send Reset Code/i })
      .filter({ visible: true })
      .click();

    await expect(page.getByRole('group', { name: /6-digit verification code/i })).toBeVisible();
    const boxes = page
      .getByRole('group', { name: /6-digit verification code/i })
      .locator('input[inputmode="numeric"]');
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

    // Should be on the Set New Password step.
    await expect(
      page.getByRole('heading', { name: /Set New Password/i }).filter({ visible: true })
    ).toBeVisible();

    // Return to Sign In should sign out and navigate to /login cleanly.
    await page.getByRole('button', { name: /Return to Sign In/i }).click();
    await expect(page).toHaveURL(/\/login/);
    // Confirm we're on the login page, not redirected to the report form
    // and not left on the reset-password screen.
    await expect(
      page.getByRole('heading', { name: /Set New Password/i }).filter({ visible: true })
    ).not.toBeVisible();
    await expect(page).not.toHaveURL(/\/report/);
  });

  test('reset: ?otp_verified=1 renders the password form on reload/back-forward', async ({
    page,
  }) => {
    await page.route('**/auth/v1/user', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ user: { id: 'test-user-id', email: 'test@test.app' } }),
      });
    });

    // Pre-set a valid Supabase session so updateUser works on this page.
    await page.goto('/reset-password?otp_verified=1&email=reset@example.com');
    await page.waitForLoadState('networkidle');

    await page.evaluate(() => {
      const session = {
        access_token: 'mock-access-token',
        refresh_token: 'mock-refresh-token',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 'test-user-id', email: 'reset@example.com' },
      };
      localStorage.setItem('sb-kiuywighvtwzwthmdxxh-auth-token', JSON.stringify(session));
      localStorage.setItem(
        'sb-kiuywighvtwzwthmdxxh-auth-token-user',
        JSON.stringify({ user: session.user }),
      );
    });

    // Reload with the otp_verified param still present — must stay on password form.
    await page.reload();
    await page.waitForLoadState('networkidle');

    await expect(
      page.getByRole('heading', { name: /Set New Password/i }).filter({ visible: true })
    ).toBeVisible();
    await expect(page.locator('input[autoComplete="new-password"]')).toHaveCount(2);
    await expect(page.getByText(/Please enter your secure new password below./i)).toBeVisible();
    await expect(page.locator('text=Work Email')).not.toBeVisible();
    await expect(page.getByRole('heading', { name: /Reset Password/i })).not.toBeVisible();
  });
});
