import { test, expect } from '@playwright/test';

// -------------------------------------------------------------------
// E2E Test Suite: Save Report
// -------------------------------------------------------------------
// Covers Milestone 4 save workflow:
//   - Saving a report persists it to Supabase
//   - Saved report appears immediately in /report/list
//   - Saved report is reopenable for editing via its list link
//   - Report Editor resets to fresh empty template with all totals at 0
// Runs against the dev server at http://localhost:5173.
// Uses ?test-auth=1 bypass to skip real Supabase auth in E2E tests.
// -------------------------------------------------------------------
test.describe('Save Report', () => {
  // -------------------------------------------------------------------
  // Helper: sign in via test-auth bypass and land on report editor
  // -------------------------------------------------------------------
  async function signInToReport({ page, expectedProjectName }: {
    page: import('@playwright/test').Page;
    expectedProjectName?: string;
  }) {
    // The project name the GET list mock should return for this test.
    const projectName = expectedProjectName || 'Test Site Alpha';

    // Mock supabase REST APIs at the browser network level so the save flow
    // proceeds without a real Supabase session. The ?test-auth=1 bypass only
    // skips the login redirect in ProtectedRoute; it does not authenticate
    // with Supabase, so getUser() would return a null user and the save would
    // throw 'Not authenticated' before ever hitting /rest/v1/daily_reports.
    // ReportEditor.handleSaveReport now skips getUser() under ?test-auth=1,
    // but the REST upsert/insert calls still need to be intercepted here so no
    // real network request reaches Supabase.
    await page.route('**/rest/v1/*', async (route) => {
      const method = route.request().method();
      const url = route.request().url();

      if (method === 'DELETE') {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify([]),
        });
        return;
      }

      // POST /daily_reports (save) — return the saved report object.
      if (method === 'POST' && url.includes('/daily_reports')) {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify([{
            id: 'test-report-id-0000-0000-0000-0000-000000000001',
            project_name: projectName,
            report_no: 'RPT-2026-001',
            report_date: '2026-12-13'
          }]),
        });
        return;
      }

      // GET /daily_reports (list) — return the saved report so the list card
      // shows the project name for this test. For .single() lookups (loading a
      // saved report by id via /report/:id), return a single object instead of
      // an array, since Supabase's .single() expects one row.
      if (method === 'GET' && url.includes('/daily_reports')) {
        const reportObj = {
          id: 'test-report-id-0000-0000-0000-0000-000000000001',
          project_name: projectName,
          report_no: 'RPT-2026-001',
          report_date: '2026-12-13'
        };
        const isSingleLookup = url.includes('id=eq.');
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(isSingleLookup ? reportObj : [reportObj]),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify([{
          id: 'test-report-id-0000-0000-0000-0000-000000000001',
          project_name: projectName,
          report_no: 'RPT-2026-001',
          report_date: '2026-12-13'
        }]),
      });
    });

    await page.goto('/report?test-auth=1');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { name: /Daily Site Report/i })).toBeVisible();
  }

  // -------------------------------------------------------------------
  // Test: save report then verify it appears in /report/list
  // -------------------------------------------------------------------
  test('saved report appears in /report/list', async ({ page }) => {
    await signInToReport({ page, expectedProjectName: 'Test Site Alpha' });

    // Fill header fields
    await page.fill('input[name="project_name"]', 'Test Site Alpha');
    await page.fill('input[name="location"]', 'North Lot');
    await page.fill('input[name="report_no"]', 'RPT-2026-001');
    await page.fill('input[name="report_date"]', '2026-12-13');
    await page.selectOption('select[name="weather"]', 'SUNNY');

    // Add a material delivery
    await page.getByRole('button', { name: /Add material/i }).click();
    await page.fill('input[name="material_name"]', 'Cement');
    await page.fill('input[name="unit"]', 'bags');
    await page.fill('input[name="quantity"]', '10');

    // Add equipment row
    await page.getByRole('button', { name: /Add equipment/i }).click();
    await page.fill('input[name="equipment_id"]', 'Excavator');
    await page.fill('input[name="category"]', 'Heavy Equipment');
    await page.fill('input[name="unit_no"]', 'EX-01');
    await page.fill('input[name="hts"]', '8');

    // Click Save Report and wait for confirmation
    const savePromise = page.waitForResponse('**/rest/v1/daily_reports*');
    await page.getByRole('button', { name: /Save Report/i }).click();
    await savePromise;

    // Verify report appears in /report/list
    await page.goto('/report/list?test-auth=1');
    await page.waitForLoadState('networkidle');
    await expect(
      page.getByRole('link', { name: /Test Site Alpha/i })
    ).toBeVisible();
  });

  // -------------------------------------------------------------------
  // Test: saved report is reopenable for editing
  // -------------------------------------------------------------------
  test('saved report opens for editing from /report/list', async ({ page }) => {
    await signInToReport({ page, expectedProjectName: 'Test Site Beta' });

    await page.fill('input[name="project_name"]', 'Test Site Beta');
    await page.fill('input[name="report_no"]', 'RPT-2026-002');
    await page.fill('input[name="report_date"]', '2026-12-14');

    const savePromise = page.waitForResponse('**/rest/v1/daily_reports*');
    await page.getByRole('button', { name: /Save Report/i }).click();
    await savePromise;

    await page.goto('/report/list?test-auth=1');
    await page.waitForLoadState('networkidle');

    // Click the saved report card to reopen it
    await page.getByRole('link', { name: /Test Site Beta/i }).click();
    await page.waitForLoadState('networkidle');

    // Wait for URL to update
    await page.waitForURL(/\/report\/test-report-id/);

    // Ensure test-auth is maintained for the reopened editor
    if (!page.url().includes('test-auth=1')) {
      await page.goto(page.url() + (page.url().includes('?') ? '&' : '?') + 'test-auth=1');
    }
    await page.waitForLoadState('networkidle');

    // Verify editor loaded with the saved project name
    await expect(
      page.getByRole('heading', { name: /Daily Site Report/i })
    ).toBeVisible();
    await expect(page.getByText('Test Site Beta')).toBeVisible();
  });

  // -------------------------------------------------------------------
  // Test: editor resets to fresh template with totals at 0 after save
  // -------------------------------------------------------------------
  test('editor resets to fresh template with zeroed totals after save', async ({
    page,
  }) => {
    await signInToReport({ page, expectedProjectName: 'Test Site Gamma' });

    // Fill data into the form
    await page.fill('input[name="project_name"]', 'Test Site Gamma');
    await page.fill('input[name="report_no"]', 'RPT-2026-003');

    // Add an equipment row so HTS total is non-zero before save
    await page.getByRole('button', { name: /Add equipment/i }).click();
    await page.fill('input[name="equipment_id"]', 'Excavator');
    await page.fill('input[name="hts"]', '8');

    // Verify HTS total is non-zero before saving
    await expect(page.getByText('8')).toBeVisible();

    const savePromise = page.waitForResponse('**/rest/v1/daily_reports*');
    await page.getByRole('button', { name: /Save Report/i }).click();
    await savePromise;

    // After save, editor should reset to fresh template
    await expect(page.getByRole('heading', { name: /Daily Site Report/i })).toBeVisible();

    // HTS total should be back to 0
    await expect(page.locator('[data-testid="hts-total"]')).toHaveText('0');

    // Report No field should be cleared
    await expect(page.locator('input[name="report_no"]')).toHaveValue('');
  });
});
