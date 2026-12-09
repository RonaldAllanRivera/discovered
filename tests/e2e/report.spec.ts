import { readFileSync } from 'node:fs';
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
  // Each tab counts everyone its email lists (stuck, and with no status date): 14 + 6 + 6 = 21 stuck + 5 with no date.
  const tabs = page.getByRole('tab');
  await expect(tabs).toHaveText([
    /Dana Wu \(14\)/,
    /Mike Torres \(6\)/,
    /Unassigned \(6\)/,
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
  await page.getByLabel('To', { exact: true }).fill('dana.wu@example.com');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download .eml' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('dana-wu.eml');

  // Keep the file as evidence, and read it back the way an email app does.
  const emlPath = `${EVIDENCE}/dana-wu.eml`;
  await download.saveAs(emlPath);
  const eml = readFileSync(emlPath, 'utf8');
  const header = (name: string) => eml.match(new RegExp(`^${name}: (.*)\\r$`, 'm'))?.[1];
  const part = (type: string) => {
    const body = eml.split(`Content-Type: ${type}; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n`)[1];
    return Buffer.from(body.split('\r\n--')[0].replace(/\r\n/g, ''), 'base64').toString('utf8');
  };
  const to = header('To');
  const subject = header('Subject');
  const text = part('text/plain');
  const html = part('text/html');
  expect(to).toBe('dana.wu@example.com');
  expect(subject).toBe('Stuck candidates: 12 to follow up, 2 to check (as of Mon 30 Nov 2026)');
  expect(text).toMatch(/^Hi Dana,\r\n/);
  expect(text).toContain('Kai Lopez');
  expect(text).not.toContain('Thanks,');
  expect(html).toContain('Kai Lopez');
  expect(html).not.toContain('Thanks,');

  // What Dana sees when it arrives: the To and Subject lines, then the email's HTML part.
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.setContent(
    `<!DOCTYPE html><body style="margin:0;background:#fff;font:14px Arial,Helvetica,sans-serif;color:#222">` +
      `<div style="padding:16px 24px;border-bottom:1px solid #ddd;background:#f6f6f6">` +
      `<div><b>To:</b> ${to}</div><div style="margin-top:6px"><b>Subject:</b> ${subject}</div></div>` +
      `<div style="padding:20px 24px">${html}</div></body>`,
  );
  await page.screenshot({ path: `${EVIDENCE}/06-eml-as-received.png`, fullPage: true });
});

test('stale file: warns, and one click uses the newest date in the file', async ({ page }) => {
  await load(page, 'public/samples/sample-export.csv', null);
  const useNewest = page.getByRole('button', { name: 'Use Mon 30 Nov 2026' });
  await expect(useNewest).toBeVisible();
  await useNewest.click();
  await expect(page.getByLabel('Counting days up to')).toHaveValue(AS_OF);
  // The button goes away with the warning, so focus moves to the date it set, not back to the top of the page.
  await expect(useNewest).toBeHidden();
  await expect(page.getByLabel('Counting days up to')).toBeFocused();
});

// A mailto link holds about 1,800 characters. Mike's email on 30 Nov fits; Dana's does not.
test('Open in email app: the whole email when it fits, otherwise copies it and opens a short draft', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  // Chromium reports every navigation the page asks for, mailto ones included, before handing them to the OS.
  // Headless Chromium has no email app, so the page itself stays put. (The preview's own loads are skipped.)
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Page.enable');
  const opened: string[] = [];
  cdp.on('Page.frameRequestedNavigation', (e) => {
    if (e.url.startsWith('mailto:')) opened.push(e.url);
  });
  await load(page, 'public/samples/sample-export.csv');
  const button = page.getByRole('button', { name: 'Open in email app' });
  const status = page.getByRole('tabpanel').getByRole('status');
  const parse = (href: string) => {
    const q = new URLSearchParams(href.slice(href.indexOf('?') + 1));
    return { to: href.slice('mailto:'.length, href.indexOf('?')), subject: q.get('subject'), body: q.get('body') ?? '' };
  };

  // Fits: the button opens a mailto with the whole email, and the page says what happened.
  await page.getByRole('tab', { name: /Mike Torres/ }).click();
  await page.getByLabel('To', { exact: true }).fill('mike.torres@example.com');
  expect(opened).toEqual([]);
  await button.click();
  await expect(status).toHaveText("Opening your email app. If it doesn't open, use Download .eml.");
  await expect.poll(() => opened.length).toBe(1);
  const mike = parse(opened[0]);
  expect(mike.to).toBe('mike.torres@example.com');
  expect(mike.subject).toBe('Stuck candidates: 4 to follow up, 2 to check (as of Mon 30 Nov 2026)');
  expect(mike.body).toMatch(/^Hi Mike,\n\nThese candidates are stuck as of Mon 30 Nov 2026/);
  expect(mike.body).toContain("No status date, so we can't tell how long.");

  // Too long: the button copies the whole email first, then opens a short draft (To, Subject, one line).
  await page.getByRole('tab', { name: /Dana Wu/ }).click();
  await page.getByLabel('To', { exact: true }).fill('dana.wu@example.com');
  await expect(page.getByText('Too long for this button')).toHaveCount(0);
  await button.click();
  await expect(status).toHaveText("Copied. Paste it into the new email. If your email app doesn't open, use Download .eml.");
  await expect.poll(() => opened.length).toBe(2);
  expect(parse(opened[1])).toEqual({
    to: 'dana.wu@example.com',
    subject: 'Stuck candidates: 12 to follow up, 2 to check (as of Mon 30 Nov 2026)',
    body: 'Select this line and paste the list over it.',
  });
  await expect(page).toHaveURL('/');

  // The clipboard holds the same rich copy as Copy email: the HTML with its table, and the plain text.
  const copied = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    const read = async (type: string) => (item.types.includes(type) ? (await item.getType(type)).text() : null);
    return { html: await read('text/html'), text: await read('text/plain') };
  });
  // The Windows clipboard stores line breaks as CRLF.
  copied.text = copied.text?.replace(/\r\n/g, '\n') ?? null;
  expect(copied.text).toMatch(/^Hi Dana,\n\nThese candidates are stuck as of Mon 30 Nov 2026, longest wait first:/);
  expect(copied.text).toContain('Kai Lopez');
  expect(copied.html).toContain('<table');
  expect(copied.html).toContain('Kai Lopez');
});

test('keyboard: the email preview shows a focus ring when tabbed to, not when clicked', async ({ page }) => {
  await load(page, 'public/samples/sample-export.csv');
  // The preview listens for focus once its document has loaded.
  const frame = await showPreview(page);
  const focused = () => frame.evaluate((el) => document.activeElement === el);
  await expect(frame).toHaveCSS('outline-style', 'none');
  await page.getByRole('button', { name: 'Download .eml' }).focus();
  await page.keyboard.press('Tab');
  expect(await focused()).toBe(true);
  // The page's focus style: a 3 px workwear-blue outline, 2 px out.
  await expect(frame).toHaveCSS('outline', '3px solid rgb(29, 78, 122)');
  await expect(frame).toHaveCSS('outline-offset', '2px');
  await page.keyboard.press('Shift+Tab');
  await expect(frame).toHaveCSS('outline-style', 'none');

  // A click inside the email gives no ring, and leaving with the keyboard doesn't stop the next Tab showing one,
  // even after a second click, which comes while the preview already has focus and so causes no focus event.
  await frame.click({ position: { x: 40, y: 40 } });
  await frame.click({ position: { x: 40, y: 40 } });
  expect(await focused()).toBe(true);
  await expect(frame).toHaveCSS('outline-style', 'none');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  expect(await focused()).toBe(true);
  await expect(frame).toHaveCSS('outline', '3px solid rgb(29, 78, 122)');
});

test('narrow screen: the tabs stay in one row, joined to the panel, and scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await load(page, 'public/samples/sample-export.csv');
  const strip = page.getByRole('tablist');
  const tabs = page.getByRole('tab');
  const bottoms = () => tabs.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().bottom));
  const panelTop = () => page.getByRole('tabpanel').evaluate((el) => el.getBoundingClientRect().top);

  // One row: every tab ends on the same line, the selected one 1 px lower, over the panel's top border.
  const b = await bottoms();
  expect(Math.max(...b) - Math.min(...b)).toBeCloseTo(1, 1);
  expect(b[0]).toBeCloseTo((await panelTop()) + 1, 1);
  expect(await strip.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);

  // The keyboard still works: End selects Needs a look, the last tab, and scrolls it fully into view.
  await tabs.first().focus();
  await page.keyboard.press('End');
  const look = page.getByRole('tab', { name: /Needs a look/ });
  await expect(look).toBeFocused();
  await expect(look).toHaveAttribute('aria-selected', 'true');
  const inView = async () => {
    const [s, l] = [(await strip.boundingBox())!, (await look.boundingBox())!];
    return l.x >= s.x && l.x + l.width <= s.x + s.width;
  };
  expect(await inView()).toBe(true);
  expect((await bottoms()).at(-1)).toBeCloseTo((await panelTop()) + 1, 1);

  // Tabbing back into the strip after it was scrolled away brings the selected tab into view again.
  await page.keyboard.press('Shift+Tab');
  await strip.evaluate((el) => el.scrollTo({ left: 0 }));
  expect(await inView()).toBe(false);
  await page.keyboard.press('Tab');
  await expect(look).toBeFocused();
  await expect.poll(inView).toBe(true);
});

// The preview shows CSV values, and allow-same-origin lets the page measure it. Two guards keep that safe:
// every value is escaped, and the sandbox never allows scripts. Check both, separately.
test('preview: a CSV cell can never run script', async ({ page }) => {
  const img = '<img src=x onerror=window.top.__ran=1>';
  const script = '<script>window.top.__ran=1</script>';
  const csv = [
    'Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score',
    `${img},ann.lee@example.com,${script},Dana Wu,Assessment Completed,2026-11-10,`,
  ].join('\n');
  await page.goto('/');
  await page.locator('input[type="file"]').setInputFiles({ name: 'hostile.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  const date = page.getByLabel('Counting days up to');
  await date.fill(AS_OF);
  await date.blur();
  const frame = await showPreview(page);

  // Escaped: the cells show as text, not as markup.
  const body = page.frameLocator('iframe[title^="Email preview"]').locator('body');
  await expect(body).toContainText(img);
  await expect(body).toContainText(script);

  // Sandboxed: scripts are off, so even a script put straight into the preview does not run.
  await expect(frame).toHaveAttribute('sandbox', 'allow-same-origin');
  await frame.evaluate((el: HTMLIFrameElement) => {
    const s = el.contentDocument!.createElement('script');
    s.textContent = 'window.top.__ran = 1';
    el.contentDocument!.body.appendChild(s);
  });
  expect(await page.evaluate(() => (window as unknown as { __ran?: number }).__ran)).toBeUndefined();
});
