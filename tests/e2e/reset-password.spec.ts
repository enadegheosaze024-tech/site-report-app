import { test, expect } from '@playwright/test';

test.describe('Reset Password Flow', () => {
  test('missing session state shows auth session missing message and link to request new reset link', async ({ page }) => {
    await page.goto('/reset-password');
    await expect(page.locator('text=Auth session missing or expired').filter({ visible: true })).toBeVisible({ timeout: 6000 });
    await expect(page.locator('text=Request a new reset link').filter({ visible: true })).toBeVisible();
  });

  test('valid session state renders new password and confirm password inputs', async ({ page }) => {
    // Mock Supabase token exchange endpoint for PKCE code grant
    await page.route('**/auth/v1/token*', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          access_token: 'mock-access-token',
          token_type: 'bearer',
          expires_in: 3600,
          refresh_token: 'mock-refresh-token',
          user: { id: 'mock-user-id', email: 'test@example.com' },
        }),
      });
    });

    // Also mock getSession
    await page.route('**/auth/v1/session*', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          access_token: 'mock-access-token',
          token_type: 'bearer',
          user: { id: 'mock-user-id', email: 'test@example.com' },
        }),
      });
    });

    await page.goto('/reset-password?code=mock-recovery-code');
    await expect(page.locator('input[placeholder="••••••••"]').filter({ visible: true }).first()).toBeVisible({ timeout: 8000 });
    await expect(page.locator('text=Set New Password').filter({ visible: true })).toBeVisible();
  });
});
