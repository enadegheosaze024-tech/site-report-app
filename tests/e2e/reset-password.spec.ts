import { test, expect } from '@playwright/test';

test.describe('Reset Password Flow', () => {
  test('missing session state shows auth session missing message and link to request new reset link', async ({ page }) => {
    // Mock auth user lookup so CI runs don't hit unmigrated live endpoints.
    await page.route('**/auth/v1/user', async (route) => {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Auth session missing' }) });
    });

    await page.route('**/auth/v1/session*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ session: null, user: null }) });
    });

    await page.goto('/reset-password');
    await expect(page.locator('h3').filter({ hasText: 'Auth session missing or expired' }).filter({ visible: true })).toBeVisible({ timeout: 6000 });
    await expect(page.locator('text=Request a new reset link').filter({ visible: true })).toBeVisible();
  });

  test('valid session state renders new password and confirm password inputs via code grant', async ({ page }) => {
    const mockPayload = {
      access_token: 'mock-access-token',
      token_type: 'bearer',
      expires_in: 3600,
      refresh_token: 'mock-refresh-token',
      user: { id: 'mock-user-id', email: 'test@example.com' },
    };

    await page.route('**/auth/v1/token*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockPayload) });
    });

    await page.route('**/auth/v1/session*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockPayload) });
    });

    // Mock auth user lookup so mocked/CI runs don't hit unmigrated live endpoints.
    await page.route('**/auth/v1/user', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: mockPayload.user }) });
    });

    // Mock the profiles lookup so mocked/CI runs don't hit unmigrated live endpoints.
    await page.route('**/rest/v1/profiles*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 'mock-user-id', is_active: true, role: 'user' }]),
      });
    });

    await page.goto('/reset-password?code=mock-recovery-code');
    await expect(page.locator('input[placeholder="••••••••"]').filter({ visible: true }).first()).toBeVisible({ timeout: 8000 });
    await expect(page.locator('text=Set New Password').filter({ visible: true })).toBeVisible();
  });

  test('valid session state renders new password and confirm password inputs via code grant (alt code)', async ({ page }) => {
    const mockPayload = {
      access_token: 'mock-access-token',
      token_type: 'bearer',
      expires_in: 3600,
      refresh_token: 'mock-refresh-token',
      user: { id: 'mock-user-id', email: 'test@example.com' },
    };

    await page.route('**/auth/v1/token*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockPayload) });
    });

    await page.route('**/auth/v1/session*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockPayload) });
    });

    // Mock auth user lookup so mocked/CI runs don't hit unmigrated live endpoints.
    await page.route('**/auth/v1/user', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: mockPayload.user }) });
    });

    // Mock the profiles lookup so mocked/CI runs don't hit unmigrated live endpoints.
    await page.route('**/rest/v1/profiles*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 'mock-user-id', is_active: true, role: 'user' }]),
      });
    });

    await page.goto('/reset-password?code=alt-recovery-code');
    await expect(page.locator('input[placeholder="••••••••"]').filter({ visible: true }).first()).toBeVisible({ timeout: 8000 });
    await expect(page.locator('text=Set New Password').filter({ visible: true })).toBeVisible();
  });

  test('token_hash and type=recovery query string is preserved before verifyOtp is called', async ({ page }) => {
    const mockPayload = {
      access_token: 'mock-access-token',
      token_type: 'bearer',
      expires_in: 3600,
      refresh_token: 'mock-refresh-token',
      user: { id: 'mock-user-id', email: 'test@example.com' },
    };

    let verifyCalled = false;
    await page.route('**/auth/v1/verify*', async (route) => {
      verifyCalled = true;
      expect(page.url()).toContain('token_hash=test-token');
      expect(page.url()).toContain('type=recovery');
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockPayload) });
    });

    await page.route('**/auth/v1/session*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockPayload) });
    });

    // Mock auth user lookup so mocked/CI runs don't hit unmigrated live endpoints.
    await page.route('**/auth/v1/user', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: mockPayload.user }) });
    });

    // Mock the profiles lookup so mocked/CI runs don't hit unmigrated live endpoints.
    await page.route('**/rest/v1/profiles*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 'mock-user-id', is_active: true, role: 'user' }]),
      });
    });

    await page.goto('/reset-password?token_hash=test-token&type=recovery');
    await expect(page.locator('input[placeholder="••••••••"]').filter({ visible: true }).first()).toBeVisible({ timeout: 8000 });
    expect(verifyCalled).toBe(true);
  });
});
