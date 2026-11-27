import { expect, test } from '@playwright/test';

import { assertNoHorizontalScroll, openApp, watchConsole } from '@x10/shared/e2e';

test('centrepiece renders, switches lenses, focuses Today item, and shows list view without console errors', async ({ page }) => {
  const consoleWatch = watchConsole(page);
  await openApp(page, '/');

  await expect(page.getByTestId('manometer-bulkhead')).toBeVisible();
  await expect(page.getByTestId('gauge-CMP-01')).toBeVisible();

  // Switch lens to Weibull beta
  await page.getByRole('radio', { name: /Weibull β/i }).click();
  await expect(page.getByTestId('manometer-bulkhead')).toBeVisible();

  // Click a gauge to open floating inspector
  await page.getByTestId('gauge-CMP-01').click();
  await expect(page.getByText(/B10 life/i)).toBeVisible();

  // Switch to list view
  await page.getByRole('radio', { name: /List/i }).click();
  await expect(page.getByRole('cell', { name: 'CMP-01' })).toBeVisible();

  // Verify ?nowebgl fallback
  await page.goto('/?nowebgl=1#/');
  await expect(page.getByTestId('manometer-bulkhead')).toBeVisible();

  await assertNoHorizontalScroll(page);
  consoleWatch.assertClean();
});

test('AC 3: Generator class with 2 failures uses its configured prior and says so', async ({ page }) => {
  const consoleWatch = watchConsole(page);
  await openApp(page, '/probability-paper');

  await expect(page.getByRole('heading', { name: 'Probability paper' })).toBeVisible();
  await page.getByRole('radio', { name: 'Generator' }).click();
  await expect(page.getByText(/Using configured class prior/i)).toBeVisible();
  await expect(page.getByText(/only 2 recorded failure/i)).toBeVisible();

  await assertNoHorizontalScroll(page);
  consoleWatch.assertClean();
});

test('AC 5: Replace task cannot be closed without a new machine or a 20+ character decision', async ({ page }) => {
  const consoleWatch = watchConsole(page);
  await openApp(page, '/ladder');

  await expect(page.getByRole('heading', { name: 'Ladder' })).toBeVisible();
  // Click first Close button (open replace order)
  await page.getByRole('button', { name: 'Close' }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();

  // Try closing with empty replacement tag -> blocked
  await page.getByRole('button', { name: 'Confirm close' }).click();
  await expect(page.getByText(/requires a replacement tag/i)).toBeVisible();

  // Switch to Record extension with short reason -> blocked
  await page.getByRole('radio', { name: 'Record extension' }).click();
  await page.getByPlaceholder(/Document inspection evidence/i).fill('Too short');
  await page.getByRole('button', { name: 'Confirm close' }).click();
  await expect(page.getByText(/at least 20 characters/i)).toBeVisible();

  // Provide valid 20+ char reason -> closes cleanly
  await page
    .getByPlaceholder(/Document inspection evidence/i)
    .fill('Ultrasonic bearing check passed; replacement scheduled for post-holiday shutdown.');
  await page.getByRole('button', { name: 'Confirm close' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  await assertNoHorizontalScroll(page);
  consoleWatch.assertClean();
});
