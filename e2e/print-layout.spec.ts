import { test, expect, type Page } from '@playwright/test';

/**
 * Print layout for the CV homepage.
 *
 * Printing `/` used to emit five A4 pages that still carried the theme teaser, the four
 * navigation panels of the footer (their Download panel is a `<button>`, which the print
 * stylesheet hides) and both display toggles — i.e. screen chrome, and no way to reach the PDF
 * the page was printed from. The print rules now drop all of it and add a plain link.
 */

async function openPrint(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1024, height: 1400 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#identity-heading')).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(600);
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(300);
}

/** Chrome writes the page tree uncompressed, so the page count is readable off the buffer. */
function pageCount(pdf: Buffer): number {
  const match = pdf.toString('latin1').match(/\/Count (\d+)/);
  return match ? Number.parseInt(match[1], 10) : 0;
}

test('screen-only chrome is dropped from the printed page', async ({ page }) => {
  await openPrint(page);

  for (const selector of [
    'app-themes-teaser',
    '.fg2-section',
    'app-theme-mode-toggle',
    'app-language-toggle',
  ]) {
    const display = await page
      .locator(selector)
      .first()
      .evaluate((element) => getComputedStyle(element).display);
    expect(display, `${selector} still prints`).toBe('none');
  }

  // The five exit panels live inside the hidden section, so no navigation panel reaches paper.
  // `getComputedStyle` keeps reporting a descendant's own `display` (a flex panel inside a
  // display:none section still computes to `flex`), so ask the elements themselves whether they
  // render anything at all.
  const visiblePanels = await page.evaluate(
    () =>
      Array.from(document.querySelectorAll('.fg2-cell')).filter(
        (cell) => cell.getClientRects().length > 0 && cell.checkVisibility(),
      ).length,
  );
  expect(visiblePanels).toBe(0);
});

test('the printed page still offers the CV file as a plain link', async ({ page }) => {
  await openPrint(page);

  const link = page.locator('main p a[href*="CV_Muhammad_Maulana_Yusuf.pdf"]');
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', 'assets/cv/CV_Muhammad_Maulana_Yusuf.pdf');
  await expect(link).toContainText('www.mmylana.my.id/assets/cv/CV_Muhammad_Maulana_Yusuf.pdf');

  // And it is print-only: the screen never shows it next to the themed button.
  await page.emulateMedia({ media: 'screen' });
  await expect(link).toBeHidden();
});

test('the printed CV is shorter than the old five-page dump', async ({ page }) => {
  await openPrint(page);
  const pdf = await page.pdf({ format: 'A4', printBackground: true });
  const pages = pageCount(pdf);
  // Five pages before the teaser and the footer panels were removed; four now.
  expect(pages, 'page count changed — re-check the print rules').toBeLessThanOrEqual(4);
  expect(pages).toBeGreaterThan(0);
});
