import { expect, test, type Page } from '@playwright/test';

const AS_OF = '2026-11-30';
const EVIDENCE = 'docs/evidence';

async function load(page: Page, file: string, asOf: string | null = AS_OF) {
  await page.goto('/');
  await page.locator('input[type="file"]').setInputFiles(file);
  const date = page.getByLabel('Counting days up to');
  await expect(date).toBeVisible();
  if (asOf) await date.fill(asOf);
  await date.blur(); // no field should show focus or a selection in screenshots
}

// Chrome does not paint an off-screen sandboxed iframe, so bring the preview into view first.
// Then wait until the preview is exactly as tall as the email (no gap below it, no scrollbar inside it),
// or, for an email too long for that, until it has stopped at its 1,600 px maximum.
const MAX_PREVIEW = 1600;
async function showPreview(page: Page) {
  const frame = page.locator('iframe[title^="Email preview"]');
  await expect(page.frameLocator('iframe[title^="Email preview"]').locator('p').first()).toBeVisible();
  await frame.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      frame.evaluate((el: HTMLIFrameElement, max: number) => {
        const root = el.contentDocument!.documentElement;
        if (el.offsetHeight === max) return 'at max';
        return Math.floor(root.clientHeight - root.getBoundingClientRect().height) === 0 ? 'fits' : 'not yet';
      }, MAX_PREVIEW),
    )
    .not.toBe('not yet');
  return frame;
}

test('sample file: summary and one tab per hiring manager', async ({ page }) => {
  await load(page, 'public/samples/sample-export.csv');
  await expect(
    page.getByText(
      '47 rows read: 1 duplicate removed, 2 conflicting rows merged, 21 stuck, 5 with no date, 5 need a look, 9 on track, 4 closed',
    ),
  ).toBeVisible();
  const tabs = page.getByRole('tab');
  await expect(tabs).toHaveText([
    /Dana Wu \(12\)/,
    /Mike Torres \(4\)/,
    /Unassigned \(5\)/,
    /Needs a look \(5\)/,
  ]);
  await showPreview(page);
  // No empty sign-off: the email app adds the sender's own signature.
  await expect(page.frameLocator('iframe[title^="Email preview"]').locator('body')).not.toContainText('Thanks,');
  await page.screenshot({ path: `${EVIDENCE}/01-sample-file.png`, fullPage: true });
});

test('messy file: the Needs a look tab explains each problem row', async ({ page }) => {
  await load(page, 'public/samples/messy/problems.csv');
  await page.getByRole('tab', { name: /Needs a look/ }).click();
  const panel = page.getByRole('tabpanel');
  await expect(panel.getByRole('cell', { name: 'On Hold', exact: true })).toBeVisible();
  await expect(panel.getByText('No candidate name').first()).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/02-messy-file.png`, fullPage: true });
});

test('empty file: says it has no candidates', async ({ page }) => {
  await load(page, 'public/samples/messy/empty.csv');
  await expect(page.getByText('This file has no candidates')).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/03-empty-file.png`, fullPage: true });
});

test('missing column: the message names Status', async ({ page }) => {
  await load(page, 'public/samples/messy/missing-status-column.csv');
  await expect(page.getByRole('alert').filter({ hasText: 'Missing column: Status' })).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/04-missing-column.png`, fullPage: true });
});

test('large file: 12,000 rows are read within 5 seconds', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type="file"]').setInputFiles('public/samples/large/applicants-12000.csv');
  await expect(page.getByText('12,000 rows read')).toBeVisible({ timeout: 5_000 });
  await page.getByLabel('Counting days up to').fill(AS_OF);
  await page.getByLabel('Counting days up to').blur();
  await expect(page.getByText('12,000 rows read')).toBeVisible();
  const frame = await showPreview(page);
  // This email lists about 1,600 candidates, so the preview stops at its maximum and scrolls inside;
  // the page itself stays a normal length.
  expect(await frame.evaluate((el: HTMLIFrameElement) => el.offsetHeight)).toBe(MAX_PREVIEW);
  await page.screenshot({ path: `${EVIDENCE}/05-large-file.png`, fullPage: true });
});

test('Download .eml saves dana-wu.eml', async ({ page }) => {
  await load(page, 'public/samples/sample-export.csv');
  await page.getByRole('tab', { name: /Dana Wu/ }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download .eml' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('dana-wu.eml');
});

test('stale file: warns, and one click uses the newest date in the file', async ({ page }) => {
  await load(page, 'public/samples/sample-export.csv', null);
  const useNewest = page.getByRole('button', { name: 'Use Mon 30 Nov 2026' });
  await expect(useNewest).toBeVisible();
  await useNewest.click();
  await expect(page.getByLabel('Counting days up to')).toHaveValue(AS_OF);
});
