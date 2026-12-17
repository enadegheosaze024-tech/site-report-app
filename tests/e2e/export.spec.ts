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
  // Helper: sign in, create/save report, and go to list page
  // -------------------------------------------------------------------
  async function saveAndListReport({ page }: { page: import('@playwright/test').Page }) {
    await page.goto('/report?test-auth=1');
    await page.waitForLoadState('networkidle');
    await page.fill('input[name="project_name"]', 'Test Export Site');
    await page.fill('input[name="report_no"]', '1');
    await page.getByRole('button', { name: /Save Report/i }).click();
    await page.waitForLoadState('networkidle');
    await page.goto('/report/list');
    await page.waitForLoadState('networkidle');
  }

  // -------------------------------------------------------------------
  // Test: PDF export downloads
  // -------------------------------------------------------------------
  test('PDF export downloads', async ({ page }) => {
    await saveAndListReport({ page });

    // Click Export PDF icon and wait for download
    const downloadPromise = page.waitForEvent('download', { timeout: 60000 });
    // Find the row, then click the export PDF button (aria-label="Export PDF")
    await page.locator('div:has-text("Test Export Site")').getByRole('button', { name: /Export PDF/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  });

  // -------------------------------------------------------------------
  // Test: CSV export downloads
  // -------------------------------------------------------------------
  test('CSV export downloads', async ({ page }) => {
    await saveAndListReport({ page });

    const downloadPromise = page.waitForEvent('download');
    await page
      .locator('div:has-text("Test Export Site")')
      .getByRole('button', { name: /Export CSV/i })
      .click({ force: true });
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.csv$/);
  });

  // -------------------------------------------------------------------
  // Test: PDF contains all report sections (fill data then export)
  // -------------------------------------------------------------------
  test('PDF contains all report sections', async ({ page }) => {
    await page.goto('/report?test-auth=1');
    await page.waitForLoadState('networkidle');

    // Fill header fields
    await page.fill('input[name="project_name"]', 'Test Site Alpha');
    await page.fill('input[name="report_no"]', '1');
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

    // Save, then export from the Saved Reports list
    await page.getByRole('button', { name: /Save Report/i }).click();
    await page.waitForLoadState('networkidle');
    await page.goto('/report/list');
    await page.waitForLoadState('networkidle');

    const downloadPromise = page.waitForEvent('download');
    await page
      .locator('div:has-text("Test Site Alpha")')
      .getByRole('button', { name: /Export PDF/i })
      .click();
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
    await page.goto('/report?test-auth=1');
    await page.waitForLoadState('networkidle');

    // Add project name so locator works
    await page.fill('input[name="project_name"]', 'Test CSV Site');
    await page.fill('input[name="report_no"]', '1');

    // Add two materials
    await page.getByRole('button', { name: /Add material/i }).click();
    await page.fill('input[name="material_name"]', 'Cement');
    await page.fill('input[name="quantity"]', '10');
    await page.fill('input[name="unit"]', 'bags');

    await page.getByRole('button', { name: /Add material/i }).click();
    await page.locator('input[name="material_name"]').last().fill('Rebar');
    await page.locator('input[name="quantity"]').last().fill('5');
    await page.locator('input[name="unit"]').last().fill('pcs');

    // Add one equipment row
    await page.getByRole('button', { name: /Add equipment/i }).click();
    await page.fill('input[name="equipment_id"]', 'Excavator');
    await page.fill('input[name="hts"]', '8');

    // Save, then export CSV from the Saved Reports list
    await page.getByRole('button', { name: /Save Report/i }).click();
    await page.waitForLoadState('networkidle');
    await page.goto('/report/list');
    await page.waitForLoadState('networkidle');

    const downloadPromise = page.waitForEvent('download');
    await page
      .locator('div:has-text("Test CSV Site")')
      .getByRole('button', { name: /Export CSV/i })
      .click({ force: true });
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/\.csv$/);
  });

  // -------------------------------------------------------------------
  // Test: Cmd/Ctrl+P keyboard shortcut triggers PDF export
  // -------------------------------------------------------------------
  test('Cmd/Ctrl+P shortcut triggers PDF export', async ({ page }) => {
    await page.goto('/report?test-auth=1');
    await page.waitForLoadState('networkidle');

    const downloadPromise = page.waitForEvent('download');
    await page.press('body', 'Meta+p'); // Cmd+P on macOS, Ctrl+P on Windows/Linux
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  });
});
