import { expect, test } from '@playwright/test';

// What the page remembers and resets between files. These pin the behaviour of useStuckReport.

const SAMPLE = 'public/samples/sample-export.csv';

test('a spreadsheet file: says to save it as CSV, and reads nothing', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'applicants.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from('not really a spreadsheet'),
  });
  // Next.js adds its own empty role="alert" route announcer, so pick the one with text.
  await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toHaveText(
    'applicants.xlsx is a spreadsheet file. In Excel, choose File, then Save As, and pick CSV. Then drop the .csv file here.',
  );
  await expect(page.getByRole('tab')).toHaveCount(0);
});

test("a manager's address is remembered the next time the page opens", async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type="file"]').setInputFiles(SAMPLE);
  await page.getByRole('tab', { name: /Mike Torres/ }).click();
  await page.getByLabel('To', { exact: true }).fill('mike.torres@example.com');

  await page.reload();
  await page.locator('input[type="file"]').setInputFiles(SAMPLE);
  await page.getByRole('tab', { name: /Mike Torres/ }).click();
  await expect(page.getByLabel('To', { exact: true })).toHaveValue('mike.torres@example.com');
  // Only Mike's address was typed, so Dana's tab is still blank.
  await page.getByRole('tab', { name: /Dana Wu/ }).click();
  await expect(page.getByLabel('To', { exact: true })).toHaveValue('');
});

test('a new file opens on its first tab, counting up to today', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type="file"]').setInputFiles(SAMPLE);
  const date = page.getByLabel('Counting days up to');
  await date.fill('2026-11-30');
  await page.getByRole('tab', { name: /Unassigned/ }).click();
  await expect(page.getByRole('tab', { name: /Unassigned/ })).toHaveAttribute('aria-selected', 'true');

  await page.locator('input[type="file"]').setInputFiles('public/samples/messy/semicolon.csv');
  await expect(page.getByRole('tab').first()).toHaveAttribute('aria-selected', 'true');
  const today = await page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  await expect(date).toHaveValue(today);
});
