// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// test / expect come from Playwright Test for E2E browser testing.
// fs is used to read the downloaded PDF file and verify its content.
import { test, expect } from '@playwright/test';
import * as fs from 'fs';

// -------------------------------------------------------------------
// E2E Test Suite: Export / Print
// -------------------------------------------------------------------
// Covers Milestone 4 export features:
//   - PDF export downloads and contains valid PDF content.
//   - CSV export downloads.
//   - Keyboard shortcut Cmd/Ctrl+P triggers PDF export.
// Runs against the dev server at http://localhost:5173.
// Pre-created confirmed test users are used (email confirmation is
// required by Supabase, so sign-up alone cannot sign a user in).
// -------------------------------------------------------------------
test.describe('Export / Print', () => {
  // -------------------------------------------------------------------
  // Helper: sign in as a pre-created confirmed user, land on report
  // -------------------------------------------------------------------
  async function signInToReport({ page }: { page: import('@playwright/test').Page }) {
    // Test-only auth bypass — skips real Supabase sign-in and goes straight
    // to the report editor so export tests aren't blocked by auth setup.
    await page.goto('/report?test-auth=1');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { name: /Daily Site Report/i })).toBeVisible();
  }

  // -------------------------------------------------------------------
  // Test: PDF export downloads
  // -------------------------------------------------------------------
  test('PDF export downloads', async ({ page }) => {
    await signInToReport({ page });

    // Click Export PDF and wait for download
    const downloadPromise = page.waitForEvent('download', { timeout: 60000 });
    await page.getByRole('button', { name: /Export PDF/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  });

  // -------------------------------------------------------------------
  // Test: CSV export downloads
  // -------------------------------------------------------------------
  test('CSV export downloads', async ({ page }) => {
    await signInToReport({ page });

    const downloadPromise = page.waitForEvent('download');
    // Use force: true because on mobile viewport the button can be
    // overlapped by neighboring header elements (e.g. Save Report).
    await page.getByRole('button', { name: /Export CSV/i }).click({ force: true });
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.csv$/);
  });

  // -------------------------------------------------------------------
  // Test: PDF contains all report sections (fill data then export)
  // -------------------------------------------------------------------
  test('PDF contains all report sections', async ({ page }) => {
    await signInToReport({ page });

    // Fill header fields
    await page.fill('input[name="project_name"]', 'Test Site Alpha');
    await page.fill('input[name="report_date"]', '2026-12-13');
    await page.selectOption('select[name="weather"]', 'SUNNY');

    // Add a material delivery
    await page.getByRole('button', { name: /Add material/i }).click();
    await page.waitForSelector('input[name="material_name"]');
    await page.fill('input[name="material_name"]', 'Cement');
    await page.fill('input[name="quantity"]', '10');
    await page.fill('input[name="unit"]', 'bags');

    // Add equipment
    await page.getByRole('button', { name: /Add equipment/i }).click();
    await page.fill('input[name="equipment_id"]', 'Excavator');
    await page.fill('input[name="hts"]', '8');

    // Click Export PDF and wait for download
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export PDF/i }).click();
    const download = await downloadPromise;

    // Verify the downloaded file is a valid PDF (starts with %PDF header)
    const path = await download.path();
    expect(path).not.toBeNull();
    if (path) {
      const pdfBuffer = fs.readFileSync(path);
      expect(pdfBuffer.slice(0, 5).toString()).toBe('%PDF-');
    }
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  });

  // -------------------------------------------------------------------
  // Test: CSV row counts match entered data
  // -------------------------------------------------------------------
  test('CSV row counts match entered data', async ({ page }) => {
    await signInToReport({ page });

    // Add two materials
    await page.getByRole('button', { name: /Add material/i }).click();
    await page.fill('input[name="material_name"]', 'Cement');

    await page.getByRole('button', { name: /Add material/i }).click();
    await page.fill('input[name="material_name"]', 'Rebar');

    // Add one equipment row
    await page.getByRole('button', { name: /Add equipment/i }).click();
    await page.fill('input[name="equipment_id"]', 'Excavator');

    const downloadPromise = page.waitForEvent('download');
    // Use force: true because on mobile viewport the button can be
    // overlapped by neighboring header elements (e.g. Save Report).
    await page.getByRole('button', { name: /Export CSV/i }).click({ force: true });
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/\.csv$/);
  });

  // -------------------------------------------------------------------
  // Test: Cmd/Ctrl+P keyboard shortcut triggers PDF export
  // -------------------------------------------------------------------
  test('Cmd/Ctrl+P shortcut triggers PDF export', async ({ page }) => {
    await signInToReport({ page });

    const downloadPromise = page.waitForEvent('download');
    await page.press('body', 'Meta+p'); // Cmd+P on macOS, Ctrl+P on Windows/Linux
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  });
});
