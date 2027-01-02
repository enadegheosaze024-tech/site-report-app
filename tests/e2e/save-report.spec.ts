import { test, expect } from '@playwright/test';

test.describe('Save Report', () => {
  async function signInToReport({ page }: {
    page: import('@playwright/test').Page;
  }) {
    let savedReport: any = {
      id: 'test-report-id-0000-0000-0000-000000000001',
      project_name: 'CONSTRUCTION OF OWERRINTA ROAD =5.5KM',
      report_no: 'RPT-2026-001',
      report_date: '2026-12-13',
    };

    await page.route('**/rest/v1/*', async (route) => {
      const method = route.request().method();
      const url = route.request().url();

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

      if (method === 'POST' && url.includes('/daily_reports')) {
        savedReport = {
          ...savedReport,
          id: 'test-report-id-0000-0000-0000-000000000001',
          project_name: body.project_name ?? 'CONSTRUCTION OF OWERRINTA ROAD =5.5KM',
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
          body: JSON.stringify(savedReport),
        });
        return;
      }

      if (method === 'GET' && url.includes('/daily_reports')) {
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

    page.on('dialog', (dialog) => dialog.accept());
    page.on('console', (msg) => console.log('BROWSER CONSOLE:', msg.text()));
  }

  test('saved report appears in /report/list', async ({ page }) => {
    await signInToReport({ page });

    await page.fill('input[name="report_no"]', 'RPT-2026-001');
    await page.fill('input[name="report_date"]', '2026-12-13');
    await page.selectOption('select[name="weather"]', 'SUNNY');

    await page.getByRole('button', { name: /Add material/i }).click();
    await page.fill('input[name="material_name"]', 'Cement');
    await page.fill('input[name="unit"]', 'bags');
    await page.fill('input[name="quantity"]', '10');

    await page.getByRole('button', { name: /Add equipment/i }).click();
    await page.fill('input[name="equipment_id"]', 'Excavator');
    await page.fill('input[name="category"]', 'Heavy Equipment');
    await page.fill('input[name="unit_no"]', 'EX-01');
    await page.fill('input[name="hts"]', '8');

    const savePromise = page.waitForResponse('**/rest/v1/daily_reports*');
    await page.getByRole('button', { name: /Save Report/i }).click();
    await page.getByRole('button', { name: /^Save changes/i }).click();
    await savePromise;

    await page.goto('/report/list?test-auth=1');
    await page.waitForLoadState('networkidle');
    await expect(
      page
        .locator('div.p-4.bg-white')
        .filter({ hasText: 'RPT-2026-001' })
        .filter({ hasNotText: 'Local draft' })
    ).toBeVisible();
  });

  test('saved report opens for editing from /report/list', async ({ page }) => {
    await signInToReport({ page });

    await page.fill('input[name="report_no"]', 'RPT-2026-002');
    await page.fill('input[name="report_date"]', '2026-12-14');

    const savePromise = page.waitForResponse('**/rest/v1/daily_reports*');
    await page.getByRole('button', { name: /Save Report/i }).click();
    await page.getByRole('button', { name: /^Save changes/i }).click();
    await savePromise;

    await page.goto('/report/list?test-auth=1');
    await page.waitForLoadState('networkidle');

    await page
      .locator('div.p-4.bg-white')
      .filter({ hasText: 'RPT-2026-002' })
      .filter({ hasNotText: 'Local draft' })
      .getByRole('button', { name: /Edit report/i })
      .click();
    await page.waitForLoadState('networkidle');

    await page.waitForURL(/\/report\/test-report-id/);

    if (!page.url().includes('test-auth=1')) {
      await page.goto(page.url() + (page.url().includes('?') ? '&' : '?') + 'test-auth=1');
    }
    await page.waitForLoadState('networkidle');

    await expect(
      page.getByRole('heading', { name: /Daily Site Report/i })
    ).toBeVisible();
  });

  test('editor resets to fresh template with zeroed totals after save', async ({
    page,
  }) => {
    await signInToReport({ page });

    await page.fill('input[name="report_no"]', 'RPT-2026-003');

    await page.getByRole('button', { name: /Add equipment/i }).click();
    await page.fill('input[name="equipment_id"]', 'Excavator');
    await page.fill('input[name="hts"]', '8');

    await expect(page.getByTestId('hts-total')).toHaveText('8');

    const savePromise = page.waitForResponse('**/rest/v1/daily_reports*');
    await page.getByRole('button', { name: /Save Report/i }).click();
    await page.getByRole('button', { name: /^Save changes/i }).click();
    await savePromise;

    await expect(page.getByRole('heading', { name: /Daily Site Report/i })).toBeVisible();
    await expect(page.locator('[data-testid="hts-total"]')).toHaveText('0');
    await expect(page.locator('input[name="report_no"]')).toHaveValue('');
  });

  test('save sign-off persists contractor and engineer fields', async ({
    page,
  }) => {
    await signInToReport({ page });

    await page.fill('input[name="report_no"]', 'RPT-2026-004');

    const savePromise = page.waitForResponse('**/rest/v1/daily_reports*');
    await page.getByRole('button', { name: /Save Report/i }).click();
    await page.getByRole('button', { name: /^Save changes/i }).click();
    await savePromise;

    await page.goto('/report/test-report-id-0000-0000-0000-000000000001?test-auth=1');
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: /Daily Site Report/i })).toBeVisible();

    await page.fill('input[name="contractor_submitted_by"]', 'John Contractor');
    await page.fill('input[name="engineer_received_by"]', 'Jane Engineer');

    const savePromise2 = page.waitForResponse('**/rest/v1/daily_reports*');
    await page.getByRole('button', { name: /Save Report/i }).click();
    await page.getByRole('button', { name: /^Save changes/i }).click();
    await savePromise2;

    await page.goto('/report/test-report-id-0000-0000-0000-000000000001?test-auth=1');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('input[name="contractor_submitted_by"]')).toHaveValue('John Contractor');
    await expect(page.locator('input[name="engineer_received_by"]')).toHaveValue('Jane Engineer');
  });

  test('New Report button from report list opens fresh blank form', async ({ page }) => {
    await signInToReport({ page });

    await page.fill('input[name="report_no"]', '999');
    const savePromise = page.waitForResponse('**/rest/v1/daily_reports*');
    await page.getByRole('button', { name: /Save Report/i }).click();
    await page.getByRole('button', { name: /^Save changes/i }).click();
    await savePromise;

    await page.goto('/report/list?test-auth=1');
    await page.waitForLoadState('networkidle');

    await page.getByRole('link', { name: /New Report/i }).click();
    await page.waitForLoadState('networkidle');

    await expect(page.locator('input[name="report_no"]')).toHaveValue('');
  });

  test('Save Report confirmation dropdown: Don\'t save changes (cancel) resets form without saving', async ({ page }) => {
    await page.goto('/report?test-auth=1');
    await page.waitForLoadState('networkidle');

    await page.fill('input[name="report_no"]', 'CANCEL-TST');

    // Click Save Report
    await page.getByRole('button', { name: /Save Report/i }).click();

    // Click Don't save changes
    await page.getByRole('button', { name: /Don't save changes/i }).click();

    // Form should be reset (report_no empty)
    await expect(page.locator('input[name="report_no"]')).toHaveValue('');
  });

  test('prevent saving completely blank report shows warning and keeps form open', async ({ page }) => {
    await page.goto('/report?test-auth=1');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('input[name="report_no"]')).toHaveValue('');

    let dialogMessage = '';
    page.once('dialog', (dialog) => {
      dialogMessage = dialog.message();
      dialog.accept();
    });

    await page.getByRole('button', { name: /Save Report/i }).click();
    await page.getByRole('button', { name: /^Save changes/i }).click();

    expect(dialogMessage).toContain('Cannot save a blank report');
    await expect(page.getByRole('heading', { name: /Daily Site Report/i })).toBeVisible();
  });

  test('opening blank report form and visiting saved reports does not create local draft', async ({ page }) => {
    await page.goto('/report?test-auth=1');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('input[name="report_no"]')).toHaveValue('');

    await page.goto('/report/list?test-auth=1');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('text=Local draft')).not.toBeVisible();
  });

  test('synced local draft is explicitly deleted from IndexedDB and notifies user', async ({ page }) => {
    const remoteReport = {
      id: 'remote-synced-id-001',
      project_name: 'CONSTRUCTION OF OWERRINTA ROAD =5.5KM',
      report_no: 'DR-2900',
      report_date: '2026-12-26',
      location: 'Abia State',
      updated_at: '2026-12-26T12:00:00.000Z',
    };

    await page.route('**/rest/v1/*', async (route) => {
      const method = route.request().method();
      const url = route.request().url();
      if (method === 'GET' && url.includes('/daily_reports')) {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify([remoteReport]),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify([]),
      });
    });

    await page.goto('/report/list?test-auth=1');
    await page.waitForLoadState('networkidle');

    // Seed a synced local draft in IndexedDB matching the remote report.
    // sync_status is 'synced' (not 'pending') so syncPendingDrafts — which
    // filters for pending drafts and deletes them — does not remove this
    // draft before fetchReportsAndCleanDrafts can process it as "synced"
    // and emit the deletion notification. See CI flakiness on save-report
    // spec where the focus/visibility event deleted the draft first.
    await page.evaluate(async () => {
      const req = indexedDB.open('site-report', 2);
      await new Promise<void>((resolve, reject) => {
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('report-drafts')) {
            db.createObjectStore('report-drafts', { keyPath: 'local_id' });
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('report-drafts', 'readwrite');
          const store = tx.objectStore('report-drafts');
          store.put({
            local_id: 'draft-synced-001',
            sync_status: 'synced',
            last_synced_at: '2026-12-26T12:00:00.000Z',
            updated_at: '2026-12-26T11:00:00.000Z', // Older than remote updated_at
            data: {
              id: 'remote-synced-id-001',
              project_name: 'CONSTRUCTION OF OWERRINTA ROAD =5.5KM',
              report_no: 'DR-2900',
              report_date: '2026-12-26',
              weather: 'SUNNY',
              remark: '',
              materials: [],
              equipment: [],
              stockpile: [],
              work: [],
            },
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });
    });

    // Reload /report/list to trigger explicit cleanup and notification
    await page.reload();
    await page.waitForLoadState('networkidle');

    // Wait for the app to finish processing drafts before checking UI
    await expect(page.getByText('Loading reports...')).not.toBeVisible();

    // Verify notification is visible (retry since background sync timing varies)
    const notification = page.getByText('Local draft for "CONSTRUCTION OF OWERRINTA ROAD =5.5KM" (#DR-2900) was deleted because it is synced.');
    await expect(notification).toBeVisible({ timeout: 15000 });

    // Verify draft was actually deleted from IndexedDB
    const remainingDrafts = await page.evaluate(async () => {
      const req = indexedDB.open('site-report', 2);
      return await new Promise<any[]>((resolve, reject) => {
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('report-drafts', 'readonly');
          const store = tx.objectStore('report-drafts');
          const getReq = store.getAll();
          getReq.onsuccess = () => resolve(getReq.result);
          getReq.onerror = () => reject(getReq.error);
        };
        req.onerror = () => reject(req.error);
      });
    });

    expect(remainingDrafts.find((d) => d.local_id === 'draft-synced-001')).toBeUndefined();
  });

  test('local draft with newer offline edits is preserved with Unsynced changes badge', async ({ page }) => {
    const remoteReport = {
      id: 'remote-unsynced-id-002',
      project_name: 'CONSTRUCTION OF OWERRINTA ROAD =5.5KM',
      report_no: 'DR-2901',
      report_date: '2026-12-26',
      location: 'Abia State',
      updated_at: '2026-12-26T10:00:00.000Z',
    };

    await page.route('**/rest/v1/*', async (route) => {
      const method = route.request().method();
      const url = route.request().url();
      if (method === 'GET' && url.includes('/daily_reports')) {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify([remoteReport]),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify([]),
      });
    });

    await page.goto('/report/list?test-auth=1');
    await page.waitForLoadState('networkidle');

    // Seed a newer local draft in IndexedDB
    await page.evaluate(async () => {
      const req = indexedDB.open('site-report', 2);
      await new Promise<void>((resolve, reject) => {
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('report-drafts')) {
            db.createObjectStore('report-drafts', { keyPath: 'local_id' });
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('report-drafts', 'readwrite');
          const store = tx.objectStore('report-drafts');
          store.put({
            local_id: 'draft-newer-002',
            sync_status: 'pending',
            last_synced_at: null,
            updated_at: '2026-12-26T14:00:00.000Z', // Newer than remote updated_at
            data: {
              id: 'remote-unsynced-id-002',
              project_name: 'CONSTRUCTION OF OWERRINTA ROAD =5.5KM',
              report_no: 'DR-2901',
              report_date: '2026-12-26',
              weather: 'SUNNY',
              remark: 'Newer offline edit',
              materials: [],
              equipment: [],
              stockpile: [],
              work: [],
            },
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });
    });

    await page.reload();
    await page.waitForLoadState('networkidle');

    // Verify safety guard kept the draft and surfaced Unsynced changes badge
    await expect(page.getByText('Unsynced changes')).toBeVisible();
    await expect(page.locator('text=Local draft for')).not.toBeVisible();
  });
});
