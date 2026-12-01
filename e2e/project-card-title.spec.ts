import { test, expect } from '@playwright/test';

/**
 * Regression guard for the scoped-package card title on `/projects`.
 *
 * `@fetch-doctor/{core,react,shared}` is one unbroken token, so the card splits it on `/` and puts a
 * `<wbr>` after the slash to give the browser the one break point that means anything
 * (scope / export) instead of letting `overflow-wrap: anywhere` break it mid-word.
 *
 * The trap this file exists for: the slash used to be loose text inside the `@for` block, and any
 * formatter that moved `/<wbr />` onto its own line turned the leading indentation into a literal
 * `" /"` text node. The rendered title then read `@fetch-doctor /{core,react,shared}` — a space that
 * is not part of the package name — while every other test in the suite still passed, because
 * nothing asserted this string. Keeping the slash inside the `<span>` removes the text node
 * entirely, and these assertions fail loudly if it ever comes back.
 */
const TITLE = '@fetch-doctor/{core,react,shared}';

function cardHeading(page: import('@playwright/test').Page) {
  const card = page.locator('app-project-card').filter({ hasText: 'fetch-doctor' }).first();
  return card.locator('h3').first();
}

test.describe('package card title', () => {
  test('keeps the scoped name intact and breakable at the slash', async ({ page }) => {
    await page.goto('/projects', { waitUntil: 'domcontentloaded' });

    const heading = cardHeading(page);
    await expect(heading).toBeVisible({ timeout: 20_000 });

    // 1. Visible name. `toHaveText` normalises whitespace, so a single stray space before the slash
    //    is enough to fail this.
    await expect(heading).toHaveText(TITLE);

    // 2. Byte-exact DOM text. `toHaveText` would happily accept a leading/trailing space beyond the
    //    normalisation it performs; this compares the raw string so "no spaces" means no spaces.
    const textContent = await heading.evaluate((node) => node.textContent);
    expect(textContent).toBe(TITLE);
    expect(textContent).not.toMatch(/\s/);

    // 3. The break opportunity is a real element, not a soft hyphen in the text.
    await expect(heading.locator('wbr')).toHaveCount(1);

    // 4. No meaningful text node anywhere in the heading: the slash lives inside the segment
    //    <span>, so the only text nodes left are the formatter's indentation. A stray `" /"` —
    //    the exact regression this file exists for — makes `.trim()` non-empty and fails here.
    const textNodes = await heading.evaluate((node) =>
      Array.from(node.childNodes)
        .filter((child) => child.nodeType === Node.TEXT_NODE)
        .map((child) => child.nodeValue ?? ''),
    );
    expect(textNodes, `stray text node(s): ${JSON.stringify(textNodes)}`).toEqual(
      textNodes.filter((value) => value.trim() === ''),
    );
  });

  test('wraps at the slash on a narrow card and stays on one line when it fits', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await page.goto('/projects', { waitUntil: 'domcontentloaded' });
    const heading = cardHeading(page);
    await expect(heading).toBeVisible({ timeout: 20_000 });
    await expect(heading).toHaveText(TITLE);
    // Measure only once the webfont has loaded: with the fallback font the title is narrower and
    // fits on one line, which would make the wrap assertion below a measurement of the wrong thing.
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    /** How many distinct text lines, and is the second segment below the first? */
    const measure = () =>
      heading.evaluate((node) => {
        const segments = Array.from(node.querySelectorAll('span'));
        const tops = segments.map((span) => Math.round(span.getBoundingClientRect().top));
        return {
          lines: new Set(tops).size,
          firstEndsWithSlash: (segments[0]?.textContent ?? '').endsWith('/'),
          secondStartsBelow: tops.length === 2 ? tops[1] > tops[0] : false,
          text: node.textContent,
        };
      });

    await expect.poll(async () => (await measure()).lines, { timeout: 10_000 }).toBe(2);
    const narrow = await measure();
    expect(narrow.firstEndsWithSlash, 'the first line must end at the slash').toBe(true);
    expect(narrow.secondStartsBelow, 'the export list must move to the next line').toBe(true);
    expect(narrow.text).toBe(TITLE);

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect.poll(async () => (await measure()).lines, { timeout: 10_000 }).toBe(1);
    expect((await measure()).text).toBe(TITLE);
  });
});
