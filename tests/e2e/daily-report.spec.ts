// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// Playwright test / expect for E2E assertions.
// No external auth/API dependencies — all Supabase endpoints are mocked
// per the CI-safety rule.
import { test, expect } from '@playwright/test';

const TEST_USER_ID = 'test-user-0000-0000-000000000001';

// -------------------------------------------------------------------
// Helper: seed a saved report in Supabase mock + IndexedDB draft store
// -------------------------------------------------------------------
// Called AFTER page.goto so IndexedDB is accessible in the page context.
// Mocks all Supabase REST endpoints so CI never depends on live services.
async function seedSavedReport(page: any, report: {
  id: string;
  project_name: string;
  report_no: string;
  report_date: string;
  weather: string;
  materials: any[];
  equipment: any[];
  stockpile: any[];
  work: any[];
}) {
  // Mock Supabase REST endpoints so CI never depends on live services.
  await page.route('**/rest/v1/*', async (route) => {
    const method = route.request().method();
    const url = route.request().url();

    if (method === 'GET' && url.includes('/daily_reports')) {
      const isSingleLookup = /[?&]id=eq\./.test(url);
      if (isSingleLookup) {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(report),
        });
      } else {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify([report]),
        });
      }
      return;
    }

    if (method === 'GET' && url.includes('/material_deliveries')) {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(report.materials),
      });
      return;
    }
    if (method === 'GET' && url.includes('/equipment_entries')) {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(report.equipment),
      });
      return;
    }
    if (method === 'GET' && url.includes('/stockpile_entries')) {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(report.stockpile),
      });
      return;
    }
    if (method === 'GET' && url.includes('/work_entries')) {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(report.work),
      });
      return;
    }

    // Default: empty success.
    await route.fulfill({
      status: 200,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify([]),
    });
  });

  // Seed an IndexedDB snapshot so the report is available even offline.
  await page.evaluate(async ({ report }) => {
    const req = indexedDB.open('site-report', 2);
    await new Promise<void>((resolve, reject) => {
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('report-snapshots')) {
          db.createObjectStore('report-snapshots', { keyPath: 'local_id' });
        }
        if (!db.objectStoreNames.contains('report-drafts')) {
          db.createObjectStore('report-drafts', { keyPath: 'local_id' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('report-snapshots', 'readwrite');
        const store = tx.objectStore('report-snapshots');
        store.put({
          local_id: report.id,
          data: report,
          sync_status: 'synced',
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  }, { report });
}

// -------------------------------------------------------------------
// E2E Test Suite: Daily Report CRUD
// -------------------------------------------------------------------
test.describe('Daily Report', () => {
  // -------------------------------------------------------------------
  // Test: offline create → reconnect → sync → verify totals
  // -------------------------------------------------------------------
  test('offline create then reconnect syncs draft and totals match', async ({ page }) => {
    // Simulate offline→online via route mocking: first save fails (offline),
    // second save succeeds (reconnected). Avoids flaky browser offline mode.
    let saveAttempts = 0;
    await page.route('**/rest/v1/*', async (route) => {
      const method = route.request().method();
      const url = route.request().url();

      if (method === 'POST' && url.includes('/daily_reports')) {
        saveAttempts++;
        const postData = route.request().postData();
        let body: any = {};
        if (postData) {
          try { body = JSON.parse(postData); } catch { body = {}; }
        }
        if (saveAttempts === 1) {
          // First attempt: simulate offline failure
          await route.fulfill({
            status: 503,
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ message: 'offline' }),
          });
          return;
        }
        // Second attempt: reconnected, sync succeeds
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...body, id: 'draft-sync-id-0001' }),
        });
        return;
      }

      if (method === 'DELETE') {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify([]),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify([]),
      });
    });

    await page.goto('/report?new=1&test-auth=1');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { name: /Daily Site Report/i })).toBeVisible();

    // Accept any alert dialogs (e.g. offline save failure) so they don't block.
    page.on('dialog', (dialog) => dialog.accept());

    // Fill header.
    await page.fill('input[name="report_no"]', 'RPT-OFFLINE-001');
    await page.fill('input[name="report_date"]', '2026-12-15');
    await page.selectOption('select[name="weather"]', 'SUNNY');

    // Add one material.
    await page.getByRole('button', { name: /Add material/i }).click();
    await page.fill('input[name="material_name"]', 'Cement');
    await page.fill('input[name="unit"]', 'bags');
    await page.fill('input[name="quantity"]', '10');

    // Add one equipment.
    await page.getByRole('button', { name: /Add equipment/i }).click();
    await page.fill('input[name="equipment_id"]', 'Excavator');
    await page.fill('input[name="category"]', 'Heavy Equipment');
    await page.fill('input[name="unit_no"]', 'EX-01');
    await page.fill('input[name="hts"]', '8');

    // Verify totals while drafting.
    await expect(page.getByTestId('hts-total')).toHaveText('8');

    // First save: simulate offline failure → data preserved locally.
    await page.getByRole('button', { name: /Save Report/i }).click();
    await page.getByRole('button', { name: /^Save changes/i }).click();
    await page.waitForTimeout(500); // let the failed save + alert settle

    // Second save: reconnected → sync succeeds.
    const savePromise = page.waitForResponse('**/rest/v1/daily_reports*');
    await page.getByRole('button', { name: /Save Report/i }).click();
    await page.getByRole('button', { name: /^Save changes/i }).click();
    await savePromise;

    // Verify totals persist after sync.
    await expect(page.getByTestId('hts-total')).toHaveText('8');
  });

  // -------------------------------------------------------------------
  // Test: empty report zero totals
  // -------------------------------------------------------------------
  test('empty report shows zero totals across all sections', async ({ page }) => {
    await page.route('**/rest/v1/*', async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify([]),
      });
    });

    await page.goto('/report?new=1&test-auth=1');
    await page.waitForLoadState('networkidle');

    await expect(page.getByTestId('hts-total')).toHaveText('0');
  });

  // -------------------------------------------------------------------
  // Test: read-only view of a saved report
  // -------------------------------------------------------------------
  test('read-only view shows all sections and totals without edit inputs', async ({ page }) => {
    const savedReport = {
      id: 'view-report-id-001',
      project_name: 'CONSTRUCTION OF OWERRINTA ROAD =5.5KM',
      report_no: 'RPT-VIEW-001',
      report_date: '2026-12-16',
      weather: 'CLOUDY',
      remark: 'View-only test report',
      contractor_submitted_by: 'John Contractor',
      contractor_submitted_at: '2026-12-16T08:00:00.000Z',
      engineer_received_by: 'Jane Engineer',
      engineer_received_at: '2026-12-16T17:00:00.000Z',
      materials: [
        { id: 'm1', report_id: 'view-report-id-001', user_id: TEST_USER_ID, sort_order: 0, material_name: 'Cement', unit: 'bags', quantity: 10 },
        { id: 'm2', report_id: 'view-report-id-001', user_id: TEST_USER_ID, sort_order: 1, material_name: 'Sand', unit: 'bags', quantity: 5 },
      ],
      equipment: [
        { id: 'e1', report_id: 'view-report-id-001', user_id: TEST_USER_ID, sort_order: 0, equipment_id: 'Excavator', category: 'Heavy Equipment', unit_no: 'EX-01', hts: 8 },
      ],
      stockpile: [
        { id: 's1', report_id: 'view-report-id-001', user_id: TEST_USER_ID, sort_order: 0, material_name: 'Gravel', unit: 'm3', quantity: 100 },
      ],
      work: [
        { id: 'w1', report_id: 'view-report-id-001', user_id: TEST_USER_ID, sort_order: 0, item_no: 1, work_description: 'Excavation', unit: 'm3', quantity: 5 },
      ],
    };

    // Navigate first so IndexedDB is accessible, then seed.
    await page.goto(`/report/view/${savedReport.id}?test-auth=1`);
    await page.waitForLoadState('networkidle');
    await seedSavedReport(page, savedReport);
    await page.reload();
    await page.waitForLoadState('networkidle');

    // Header displayed read-only.
    await expect(page.getByRole('heading', { name: /Daily Site Report/i })).toBeVisible();
    await expect(page.locator('text=RPT-VIEW-001')).toBeVisible();
    await expect(page.locator('text=CLOUDY')).toBeVisible();

    // Sections displayed (read-only text, no add buttons).
    await expect(page.getByText('Delivery of Materials')).toBeVisible();
    await expect(page.getByText('Cement')).toBeVisible();
    await expect(page.getByText('Machines & Equipment')).toBeVisible();
    await expect(page.getByText('Excavator')).toBeVisible();
    await expect(page.getByText('Material Stockpile')).toBeVisible();
    await expect(page.getByText('Gravel')).toBeVisible();
    await expect(page.getByText('Work Entries')).toBeVisible();
    await expect(page.getByText('Excavation')).toBeVisible();

    // Sign-off fields.
    await expect(page.getByText('John Contractor')).toBeVisible();
    await expect(page.getByText('Jane Engineer')).toBeVisible();

    // Totals strip shows computed values, all zero-safe.
    await expect(page.getByTestId('hts-total')).toHaveText('8');

    // No "Add" buttons in read-only view.
    await expect(page.getByRole('button', { name: /Add material/i })).not.toBeVisible();
    await expect(page.getByRole('button', { name: /Add equipment/i })).not.toBeVisible();

    // No link to /ledger (private ledger isolation).
    await expect(page.getByRole('link', { name: /ledger/i })).not.toBeVisible();
  });

  // -------------------------------------------------------------------
  // Test: saved report appears in list
  // -------------------------------------------------------------------
  test('saved report appears in /report/list', async ({ page }) => {
    const savedReport = {
      id: 'list-report-id-001',
      project_name: 'CONSTRUCTION OF OWERRINTA ROAD =5.5KM',
      report_no: 'RPT-LIST-001',
      report_date: '2026-12-17',
      weather: 'SUNNY',
      remark: '',
      contractor_submitted_by: null,
      contractor_submitted_at: null,
      engineer_received_by: null,
      engineer_received_at: null,
      materials: [],
      equipment: [],
      stockpile: [],
      work: [],
    };

    // Navigate first so IndexedDB is accessible, then seed.
    await page.goto('/report/list?test-auth=1');
    await page.waitForLoadState('networkidle');
    await seedSavedReport(page, savedReport);
    await page.reload();
    await page.waitForLoadState('networkidle');

    await expect(
      page
        .locator('div.p-4.bg-white')
        .filter({ hasText: 'RPT-LIST-001' })
        .filter({ hasNotText: 'Local draft' })
    ).toBeVisible();
  });
});
