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

    // Stateful mock: remembers the last saved report so GET lookups reflect
    // what was POSTed (including sign-off fields after a Save Sign-off).
    let savedReport: any = {
      id: 'test-report-id-0000-0000-0000-0000-000000000001',
      project_name: projectName,
      report_no: 'RPT-2026-001',
      report_date: '2026-12-13',
    };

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

      // Only read the request body for POST requests (GETs have no body).
      let body: any = {};
      if (method === 'POST') {
        const postData = route.request().postData();
        if (postData) {
          try {
            body = JSON.parse(postData);
          } catch {
            body = {};
          }
        }
      }

      if (method === 'DELETE') {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify([]),
        });
        return;
      }

      // POST /daily_reports (save) — remember the saved report so subsequent
      // GET /report/:id lookups return the same data (including sign-off fields).
      if (method === 'POST' && url.includes('/daily_reports')) {
        savedReport = {
          ...savedReport,
          id: 'test-report-id-0000-0000-0000-0000-000000000001',
          project_name: body.project_name ?? projectName,
          report_no: body.report_no ?? savedReport.report_no,
          report_date: body.report_date ?? savedReport.report_date,
          remark: body.remark ?? savedReport.remark,
          contractor_submitted_by: body.contractor_submitted_by ?? savedReport.contractor_submitted_by,
          contractor_submitted_at: body.contractor_submitted_at ?? savedReport.contractor_submitted_at,
          engineer_received_by: body.engineer_received_by ?? savedReport.engineer_received_by,
          engineer_received_at: body.engineer_received_at ?? savedReport.engineer_received_at,
        };
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify([savedReport]),
        });
        return;
      }

      // GET /daily_reports (list) — return the saved report so the list card
      // shows the project name for this test. For .single() lookups (loading a
      // saved report by id via /report/:id), return a single object instead of
      // an array, since Supabase's .single() expects one row.
      if (method === 'GET' && url.includes('/daily_reports')) {
        // Match id=eq. as a distinct query parameter (preceded by ? or &) so
        // that user_id=eq. (from ReportList's .eq('user_id', ...)) is not
        // mistaken for a single-record lookup.
        const isSingleLookup = /[?&]id=eq\./.test(url);
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(isSingleLookup ? savedReport : [savedReport]),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify([savedReport]),
      });
    });

    await page.goto('/report?test-auth=1');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { name: /Daily Site Report/i })).toBeVisible();

    // Auto-dismiss the "Report saved" alert so navigation isn't blocked.
    page.on('dialog', (dialog) => dialog.accept());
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
    // Use the Supabase report card's href (contains test-report-id) to
    // distinguish it from the local IndexedDB draft card, which shares the same
    // project name / report_no after auto-save persists header values to
    // IndexedDB.
    await expect(
      page.locator('a[href*="test-report-id"]').filter({ hasText: /RPT-2026-001/ })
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

    // Click the saved report card (Supabase card, identified by its href) to
    // reopen it. The local IndexedDB draft card shares the same project name /
    // report_no after auto-save, so match by href to avoid a strict-mode match.
    await page.locator('a[href*="test-report-id"]').filter({ hasText: /RPT-2026-002/ }).click();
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
    await expect(page.getByText(/Test Site Beta/)).toBeVisible();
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

  // -------------------------------------------------------------------
  // Test: save sign-off is responsive and persists to Supabase
  // -------------------------------------------------------------------
  test('save sign-off persists contractor and engineer fields', async ({
    page,
  }) => {
    await signInToReport({ page, expectedProjectName: 'Test Site Delta' });

    await page.fill('input[name="project_name"]', 'Test Site Delta');
    await page.fill('input[name="report_no"]', 'RPT-2026-004');

    const savePromise = page.waitForResponse('**/rest/v1/daily_reports*');
    await page.getByRole('button', { name: /Save Report/i }).click();
    await savePromise;

    // Reopen the saved report directly by its known id (from the mock).
    await page.goto('/report/test-report-id-0000-0000-0000-000000000001?test-auth=1');
    await page.waitForLoadState('networkidle');

    // Verify editor loaded with the saved project name
    await expect(page.getByRole('heading', { name: /Daily Site Report/i })).toBeVisible();
    await expect(page.getByText(/Test Site Delta/)).toBeVisible();

    // Fill sign-off fields
    await page.fill('input[name="contractor_submitted_by"]', 'John Contractor');
    await page.fill('input[name="engineer_received_by"]', 'Jane Engineer');

    const savePromise2 = page.waitForResponse('**/rest/v1/daily_reports*');
    await page.getByRole('button', { name: /Save Report/i }).click();
    await savePromise2;

    // Reopen again and verify sign-off fields persisted
    await page.goto('/report/test-report-id-0000-0000-0000-000000000001?test-auth=1');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('input[name="contractor_submitted_by"]')).toHaveValue('John Contractor');
    await expect(page.locator('input[name="engineer_received_by"]')).toHaveValue('Jane Engineer');
  });
});
