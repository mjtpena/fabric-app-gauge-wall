import fs from 'node:fs';
import path from 'node:path';

import { test } from '@playwright/test';

import { openApp } from '@x10/shared/e2e';

const OUT_DIR = path.resolve(import.meta.dirname, '..', 'docs', 'redesign');

test.skip(!process.env.SCREENSHOTS, 'Set SCREENSHOTS=1 to capture redesign screenshots');

test('capture 6 high-signal screenshots', async ({ page }, testInfo) => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const isDesktop = testInfo.project.name === 'desktop';

  if (isDesktop) {
    // 1. desktop-light-stage.png
    await openApp(page, '/');
    await page.getByTestId('manometer-bulkhead').waitFor();
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      document.documentElement.dataset.theme = 'light';
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-light-stage.png') });

    // 2. desktop-dark-stage.png
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      document.documentElement.dataset.theme = 'dark';
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-dark-stage.png') });

    // 3. desktop-lens.png (Weibull beta lens + gauge selected)
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      document.documentElement.dataset.theme = 'light';
    });
    await page.getByRole('radio', { name: /Weibull β/i }).click();
    await page.getByTestId('gauge-CMP-01').click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-lens.png') });

    // 4. desktop-tool.png (Probability paper)
    await openApp(page, '/probability-paper');
    await page.getByRole('heading', { name: 'Probability paper' }).waitFor();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-tool.png') });
  } else {
    // 5. phone-light-stage.png
    await openApp(page, '/');
    await page.getByTestId('manometer-bulkhead').waitFor();
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      document.documentElement.dataset.theme = 'light';
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, 'phone-light-stage.png') });

    // 6. phone-dark-stage.png
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      document.documentElement.dataset.theme = 'dark';
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, 'phone-dark-stage.png') });
  }
});
