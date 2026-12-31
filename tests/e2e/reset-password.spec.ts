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
});
