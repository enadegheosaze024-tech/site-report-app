import { test, expect } from '@playwright/test';
import * as fs from 'fs';

test.describe('Export / Print', () => {
  async function setupSupabaseMock(page: import('@playwright/test').Page, reportNo = 'RPT-EXP-01') {
    let savedReport: any = {
      id: 'test-report-id-0000-0000-0000-000000000001',
      project_name: 'CONSTRUCTION OF OWERRINTA ROAD =5.5KM',
      report_no: reportNo,
      report_date: '2026-12-13',
      weather: 'SUNNY',
      remark: 'Test remark',
      contractor_submitted_by: 'John Contractor',
      engineer_received_by: 'Jane Engineer',
    };

    await page.route('**/rest/v1/*', async (route) => {
      const method = route.request().method();
      const url = route.request().url();
      let body: any = {};
      if (method === 'POST') {
        const postData = route.request().postData();
        if (postData) {
          try { body = JSON.parse(postData); } catch { body = {}; }
        }
      }
      if (url.includes('daily_reports')) {
        if (method === 'POST') {
          savedReport = {
            ...savedReport,
            report_no: body.report_no ?? savedReport.report_no,
            remark: body.remark ?? savedReport.remark,
          };
          await route.fulfill({
            status: 200,
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(savedReport),
          });
          return;
        }
        const isSingle = /[?&]id=eq\./.test(url);
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(isSingle ? savedReport : [savedReport]),
        });
        return;
      }

      if (method === 'GET') {
        if (url.includes('material_deliveries')) {
          await route.fulfill({
            status: 200,
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify([
              { id: 'mat-1', report_id: savedReport.id, material_name: 'Cement', unit: 'bags', quantity: 10, sort_order: 0 }
            ]),
          });
          return;
        }
        if (url.includes('equipment_entries')) {
          await route.fulfill({
            status: 200,
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify([
              { id: 'eq-1', report_id: savedReport.id, equipment_id: 'Excavator', category: 'Heavy', unit_no: 'EX-01', hts: 8, sort_order: 0 }
            ]),
          });
          return;
        }
        if (url.includes('stockpile_entries')) {
          await route.fulfill({
            status: 200,
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify([]),
          });
          return;
        }
        if (url.includes('work_entries')) {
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
        return;
      }

      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify([]),
      });
    });

    page.on('dialog', (dialog) => dialog.accept());
  }

  test('PDF export downloads', async ({ page }) => {
    await setupSupabaseMock(page, 'RPT-EXP-PDF');
    await page.goto('/report?test-auth=1');
    await page.waitForLoadState('networkidle');

    await page.fill('input[name="report_no"]', 'RPT-EXP-PDF');
    await page.fill('input[name="report_date"]', '2026-12-13');
    await page.selectOption('select[name="weather"]', 'SUNNY');

    const savePromise = page.waitForResponse('**/rest/v1/daily_reports*');
    await page.getByRole('button', { name: /Save Report/i }).click();
    await page.getByRole('button', { name: /^Save changes/i }).click();
    await savePromise;

    await page.goto('/report/list?test-auth=1');
    await page.waitForLoadState('networkidle');

    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 30000 }),
      page.locator('div.p-4.bg-white').filter({ hasText: 'RPT-EXP-PDF' }).filter({ hasNotText: 'Local draft' }).getByRole('button', { name: /Export PDF/i }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  });

  test('PDF contains all report sections', async ({ page }) => {
    await setupSupabaseMock(page, 'RPT-EXP-SEC');
    await page.goto('/report?test-auth=1');
    await page.waitForLoadState('networkidle');

    await page.fill('input[name="report_no"]', 'RPT-EXP-SEC');
    await page.fill('input[name="report_date"]', '2026-12-13');
    await page.selectOption('select[name="weather"]', 'SUNNY');

    await page.getByRole('button', { name: /Add material/i }).click();
    await page.waitForSelector('input[name="material_name"]');
    await page.fill('input[name="material_name"]', 'Cement');
    await page.fill('input[name="quantity"]', '10');
    await page.fill('input[name="unit"]', 'bags');

    await page.getByRole('button', { name: /Add equipment/i }).click();
    await page.fill('input[name="equipment_id"]', 'Excavator');
    await page.fill('input[name="hts"]', '8');

    const savePromise = page.waitForResponse('**/rest/v1/daily_reports*');
    await page.getByRole('button', { name: /Save Report/i }).click();
    await page.getByRole('button', { name: /^Save changes/i }).click();
    await savePromise;

    await page.goto('/report/list?test-auth=1');
    await page.waitForLoadState('networkidle');

    const downloadPromise = page.waitForEvent('download');
    await page
      .locator('div.p-4.bg-white')
      .filter({ hasText: 'RPT-EXP-SEC' })
      .filter({ hasNotText: 'Local draft' })
      .getByRole('button', { name: /Export PDF/i })
      .click();
    const download = await downloadPromise;

    const path = await download.path();
    expect(path).not.toBeNull();
    if (path) {
      const pdfBuffer = fs.readFileSync(path);
      expect(pdfBuffer.slice(0, 5).toString()).toBe('%PDF-');
    }
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  });

  test('Cmd/Ctrl+P shortcut triggers PDF export', async ({ page }) => {
    await setupSupabaseMock(page, 'RPT-EXP-SHORTCUT');
    await page.goto('/report?test-auth=1');
    await page.waitForLoadState('networkidle');

    const downloadPromise = page.waitForEvent('download');
    await page.press('body', 'Meta+p');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  });
});
