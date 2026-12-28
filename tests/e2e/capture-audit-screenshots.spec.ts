import { test } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test('capture UI audit screenshots across viewports', async ({ page }) => {
  const dir = path.resolve('audit-screenshots');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const viewports = [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'mobile', width: 390, height: 844 },
  ];

  const routes = [
    { path: '/login', name: 'login' },
    { path: '/signup', name: 'signup' },
    { path: '/forgot-password', name: 'forgot-password' },
    { path: '/report', name: 'report-editor' },
    { path: '/ledger', name: 'ledger' },
  ];

  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const route of routes) {
      try {
        await page.goto(`http://localhost:5173${route.path}`, { waitUntil: 'networkidle', timeout: 10000 });
        await page.waitForTimeout(1000);
        await page.screenshot({ path: path.join(dir, `${route.name}-${vp.name}.png`), fullPage: true });
      } catch (e) {
        console.error(`Failed to capture ${route.path} at ${vp.name}:`, e);
      }
    }
  }
});
