import { expect, test, type Locator } from '@playwright/test';

// Many Windows laptops run at 125%. Chrome then draws a 1 px border as one device pixel, 0.8 px,
// so sizes measured in whole pixels are off by up to 1 px. Playwright's deviceScaleFactor only pretends:
// the border stays 1 px. So this file starts Chrome as if it were on a real 125% screen.
test.use({ launchOptions: { args: ['--force-device-scale-factor=1.25'] } });

const AS_OF = '2026-11-30';
const PREVIEW = 'iframe[title^="Email preview"]';

// Watches the preview for 20 frames: it should keep one height, show no scrollbar, and leave no gap below the email.
const settled = (frame: Locator) =>
  frame.evaluate(async (el: HTMLIFrameElement) => {
    const heights = new Set<number>();
    for (let i = 0; i < 20; i++) {
      heights.add(el.getBoundingClientRect().height);
      await new Promise((r) => requestAnimationFrame(r));
    }
    const root = el.contentDocument!.documentElement;
    // The gap is measured in exact fractions too: at 125% clientHeight rounds the view to a whole pixel.
    const s = getComputedStyle(el);
    const box = [s.paddingTop, s.paddingBottom, s.borderTopWidth, s.borderBottomWidth].reduce((sum, v) => sum + parseFloat(v), 0);
    const view = el.getBoundingClientRect().height - box;
    return {
      oneHeight: heights.size === 1,
      scrollbar: el.contentWindow!.innerWidth > root.clientWidth,
      gapBelow: view - root.getBoundingClientRect().height >= 1,
    };
  });

test('125% screen: the preview fits each email once and holds still, on every tab', async ({ page }) => {
  for (const file of ['public/samples/sample-export.csv', 'public/samples/messy/problems.csv']) {
    await page.goto('/');
    await page.locator('input[type="file"]').setInputFiles(file);
    const date = page.getByLabel('Counting days up to');
    await date.fill(AS_OF);
    await date.blur();
    // The screen really is at 125%: the preview's 1 px border is drawn as 0.8 px.
    await expect(page.locator(PREVIEW)).toHaveCSS('border-top-width', '0.8px');

    const tabs = page.getByRole('tab');
    for (let i = 0; i < (await tabs.count()); i++) {
      await tabs.nth(i).click();
      const frame = page.locator(PREVIEW);
      if ((await frame.count()) === 0) continue; // Needs a look shows a table, not an email
      await page.frameLocator(PREVIEW).locator('p').first().waitFor();
      // Chrome does not paint an off-screen sandboxed iframe, so bring it into view without waiting for it to hold still.
      await frame.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await expect
        .poll(() => settled(frame), { message: `${file.split('/').pop()}, ${await tabs.nth(i).innerText()}` })
        .toEqual({ oneHeight: true, scrollbar: false, gapBelow: false });
    }
  }
});
