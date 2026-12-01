import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * `/cover-letter` is an unlisted personal tool, so it is deliberately absent from the route matrix
 * in `accessibility.spec.ts`. Everything it needs is asserted here: it must stay unlisted, stay
 * noindex, keep its deterministic job-description matching, persist and reset its draft, never
 * scroll sideways, and pass the same axe rule sets as the public pages.
 */

const ROUTE = '/cover-letter';

const ANGULAR_JD =
  'Senior Angular engineer. RxJS and Tailwind CSS on corporate banking products, PrimeNG a plus. ' +
  'Remote from Indonesia.';

const REACT_JD =
  'We are hiring a React developer with TypeScript, Next.js and Ant Design. Enterprise dashboards, ' +
  'accessibility (WCAG), Playwright and Vitest tests.';

/** Load the builder and wait for the preview to be interactive. */
async function openBuilder(page: Page, viewport = { width: 1440, height: 900 }): Promise<void> {
  await page.setViewportSize(viewport);
  await page.goto(ROUTE);
  await expect(page.locator('#letter-preview')).toBeVisible({ timeout: 15_000 });
  // The draft effect writes on the first change; give the initial render one frame to settle.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

const blockTitles = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll('.cl-block .font-bold')].map((node) =>
      (node.textContent ?? '').trim(),
    ),
  );

const letterLeads = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll('.cl-letter__lead')].map((node) =>
      (node.textContent ?? '').trim(),
    ),
  );

const firstRecommendation = (page: Page): Promise<string> =>
  page.evaluate(() =>
    (document.querySelector('.cl-recommendation .font-semibold')?.textContent ?? '').trim(),
  );

const previewText = (page: Page): Promise<string> =>
  page.evaluate(() =>
    (document.querySelector('.cl-letter')?.textContent ?? '').replace(/\s+/g, ' '),
  );

test.describe('cover-letter: unlisted and noindex', () => {
  test('serves a noindex page with its own title', async ({ page }) => {
    await openBuilder(page);

    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    );
    await expect(page).toHaveTitle('Cover Letter Builder — Muhammad Maulana Yusuf');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /unlisted/i);
  });

  test('drops the noindex tag again when navigating away', async ({ page }) => {
    await openBuilder(page);
    await page.goto('/');
    await expect(page.locator('#skills-heading')).toBeAttached({ timeout: 15_000 });
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  });

  test('is not linked from the CV, the teaser, the footer, or the sitemap', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#skills-heading')).toBeAttached({ timeout: 15_000 });

    const links = await page.evaluate(() =>
      [...document.querySelectorAll('a[href]')].map((anchor) => anchor.getAttribute('href') ?? ''),
    );
    expect(links.some((href) => href.includes('cover-letter'))).toBe(false);

    // The nav, teaser and footer live in the shell; check the whole document instead of guessing
    // which component owns a link.
    expect(await page.locator('body').innerHTML()).not.toContain('cover-letter');

    const sitemap = await page.request.get('/sitemap.xml');
    expect(sitemap.ok()).toBe(true);
    expect(await sitemap.text()).not.toContain('cover-letter');
  });
});

test.describe('cover-letter: job-description matcher', () => {
  test('a React description selects the React emphasis and React projects', async ({ page }) => {
    await openBuilder(page);
    await page.locator('textarea').first().fill(REACT_JD);
    await expect(page.locator('.cl-chip').first()).toBeVisible();

    expect(await firstRecommendation(page)).toContain('React');
    const chips = await page.evaluate(() =>
      [...document.querySelectorAll('.cl-chip')].map((chip) => chip.textContent ?? ''),
    );
    expect(chips.join(' ')).toMatch(/React/);
    expect(chips.join(' ')).toMatch(/Ant Design/);
    expect(await previewText(page)).toMatch(/React/);
  });

  test('an Angular description selects the Angular emphasis instead', async ({ page }) => {
    await openBuilder(page);
    await page.locator('textarea').first().fill(REACT_JD);
    await expect(page.locator('.cl-chip').first()).toBeVisible();
    expect(await firstRecommendation(page)).toContain('React');
    const reactLetter = await previewText(page);

    await page.locator('textarea').first().fill(ANGULAR_JD);
    await expect.poll(async () => firstRecommendation(page)).toContain('Angular');

    const chips = await page.evaluate(() =>
      [...document.querySelectorAll('.cl-chip')].map((chip) => chip.textContent ?? ''),
    );
    expect(chips.join(' ')).toMatch(/Angular/);
    expect(chips.join(' ')).toMatch(/Banking/);

    // The two descriptions must produce different letters, not just different chips.
    const angularLetter = await previewText(page);
    expect(angularLetter).not.toBe(reactLetter);
    expect(angularLetter).toContain('Angular');
    expect(reactLetter).toContain('React');
  });

  test('ranks Kopra and Bea Cukai above the two-month Lawencon stint', async ({ page }) => {
    await openBuilder(page);
    await page.locator('textarea').first().fill(ANGULAR_JD);
    await expect.poll(async () => firstRecommendation(page)).toContain('Angular');

    // Two roles, in the order the writer asked for: the best match first, then recency.
    const picks = await page.evaluate(() =>
      [...document.querySelectorAll('.cl-letter__list li')]
        .slice(0, 2)
        .map((item) => (item.textContent ?? '').trim()),
    );
    expect(picks[0]).toContain('Kopra by Bank Mandiri');
    expect(picks[1]).toContain('Bea dan Cukai');
    expect(picks.join(' ')).not.toContain('Lawencon Internasional');

    // And the letter reads as prose: no all-caps resume headings anywhere in it.
    expect(
      await page.evaluate(
        () => document.querySelectorAll('.cl-letter h1, .cl-letter h2, .cl-letter h3').length,
      ),
    ).toBe(0);
    const body = await previewText(page);
    expect(body).not.toMatch(/HIGHLIGHTS/);
    expect(body).toContain('Selected experience:');
  });

  test('the suggested hook fills the letter and can be edited', async ({ page }) => {
    await openBuilder(page);
    await page.locator('textarea').first().fill(REACT_JD);

    const hookBox = page.locator('textarea').nth(1);
    const suggestion = await hookBox.getAttribute('placeholder');
    expect(suggestion ?? '').toContain('I am applying for');

    await hookBox.fill('A hand-written opening for this application.');
    await expect.poll(async () => previewText(page)).toContain('A hand-written opening');
  });
});

test.describe('cover-letter: blocks, persistence and reset', () => {
  test('adds, removes and reorders blocks with buttons only', async ({ page }) => {
    await openBuilder(page);

    const defaults = ['Experience highlights', 'Project highlights', 'Availability & logistics'];
    expect(await blockTitles(page)).toEqual(defaults);
    expect(await letterLeads(page)).toEqual([
      'Selected experience:',
      'Public work & verification:',
    ]);

    // Add the evidence block from "Available blocks".
    await page.getByRole('button', { name: '+ Add Craft & testing proof' }).click();
    await expect.poll(async () => blockTitles(page)).toContain('Craft & testing proof');
    await expect.poll(async () => letterLeads(page)).toContain('On testing and accessibility:');

    // It lands last, so each "move up" click must walk it one slot towards the top.
    const craftIndex = async (): Promise<number> =>
      (await blockTitles(page)).indexOf('Craft & testing proof');
    expect(await craftIndex()).toBe(3);

    await page.getByRole('button', { name: /Move up: Craft & testing proof/i }).click();
    await expect.poll(craftIndex).toBe(2);
    await page.getByRole('button', { name: /Move up: Craft & testing proof/i }).click();
    await expect.poll(craftIndex).toBe(1);
    await page.getByRole('button', { name: /Move down: Craft & testing proof/i }).click();
    await expect.poll(craftIndex).toBe(2);

    // And remove it again.
    await page.getByRole('button', { name: /Remove: Craft & testing proof/i }).click();
    await expect.poll(async () => blockTitles(page)).toEqual(defaults);
  });

  test('reorders by drag and drop', async ({ page }) => {
    await openBuilder(page);

    const first = page.locator('.cl-block').first();
    const third = page.locator('.cl-block').nth(2);
    await first.dragTo(third);

    await expect.poll(async () => (await blockTitles(page))[0]).not.toBe('Experience highlights');
    expect(await blockTitles(page)).toContain('Experience highlights');
  });

  test('persists the draft across a reload and resets it on demand', async ({ page }) => {
    await openBuilder(page);
    await page.locator('textarea').first().fill(REACT_JD);
    await page.getByRole('button', { name: '+ Add Craft & testing proof' }).click();
    await page.getByLabel('Company').fill('Contoh Teknologi');
    await page.getByLabel('Role').fill('Senior Frontend Engineer');

    await expect
      .poll(() => page.evaluate(() => window.localStorage.getItem('mmylana_cover_letter_draft_v1')))
      .toContain('Contoh Teknologi');

    await page.reload();
    await expect(page.locator('#letter-preview')).toBeVisible({ timeout: 15_000 });

    await expect(page.getByLabel('Company')).toHaveValue('Contoh Teknologi');
    await expect(page.getByLabel('Role')).toHaveValue('Senior Frontend Engineer');
    await expect.poll(async () => blockTitles(page)).toContain('Craft & testing proof');
    await expect(page.locator('textarea').first()).toHaveValue(REACT_JD);
    await expect.poll(async () => previewText(page)).toContain('Contoh Teknologi');

    await page.getByRole('button', { name: 'Reset draft' }).click();
    await expect(page.getByLabel('Company')).toHaveValue('');
    await expect(page.locator('textarea').first()).toHaveValue('');
    await expect
      .poll(async () => blockTitles(page))
      .toEqual(['Experience highlights', 'Project highlights', 'Availability & logistics']);
    await expect
      .poll(() => page.evaluate(() => window.localStorage.getItem('mmylana_cover_letter_draft_v1')))
      .not.toContain('Contoh Teknologi');
  });

  test('recovers from a corrupt stored draft', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('mmylana_cover_letter_draft_v1', '{"version":1,"blocks":42');
    });
    await page.goto(ROUTE);
    await expect(page.locator('#letter-preview')).toBeVisible({ timeout: 15_000 });

    // The builder still renders a complete, valid letter.
    await expect
      .poll(async () => blockTitles(page))
      .toEqual(['Experience highlights', 'Project highlights', 'Availability & logistics']);
  });
});

test.describe('cover-letter: outputs', () => {
  test('copies the plain text and confirms it', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openBuilder(page);
    await page.getByLabel('Company').fill('Contoh Teknologi');

    await page.getByRole('button', { name: 'Copy plain text' }).click();
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();

    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toContain('Muhammad Maulana Yusuf');
    expect(clipboard).toContain('Contoh Teknologi');
    expect(clipboard).toContain('Sincerely,');
  });

  test('downloads .txt and .md with the documented file names', async ({ page }) => {
    await openBuilder(page);
    await page.getByLabel('Company').fill('Contoh Teknologi');

    for (const extension of ['txt', 'md'] as const) {
      const downloadPromise = page.waitForEvent('download');
      await page.getByRole('button', { name: `Download .${extension}` }).click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toBe(
        `Cover_Letter_Contoh_Teknologi_Muhammad_Maulana_Yusuf.${extension}`,
      );
    }
  });

  test('prints only the letter', async ({ page }) => {
    await openBuilder(page);
    await page.emulateMedia({ media: 'print' });

    // The builder chrome disappears; the letter itself stays and turns monochrome.
    await expect(page.locator('.cl-chrome').first()).toBeHidden();
    await expect(page.locator('#letter-preview')).toBeVisible();
    const colour = await page.evaluate(() => {
      const letter = document.querySelector('.cl-letter');
      return letter ? getComputedStyle(letter).color : '';
    });
    expect(colour).toBe('rgb(0, 0, 0)');
  });
});

test.describe('cover-letter: layout and accessibility', () => {
  for (const viewport of [
    { label: '320x640', width: 320, height: 640 },
    { label: '768x1024', width: 768, height: 1024 },
    { label: '1440x900', width: 1440, height: 900 },
  ]) {
    test(`never scrolls sideways at ${viewport.label}`, async ({ page }) => {
      await openBuilder(page, { width: viewport.width, height: viewport.height });
      await page.locator('textarea').first().fill(REACT_JD);
      await page.getByLabel('Company').fill('Contoh Teknologi Yang Namanya Panjang Sekali');

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, 'the builder scrolls horizontally').toBe(0);
    });
  }

  test('passes the axe WCAG 2.1 AA scans', async ({ page }) => {
    await openBuilder(page);
    await page.locator('textarea').first().fill(REACT_JD);
    await page.getByRole('button', { name: '+ Add Craft & testing proof' }).click();

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });

  test('keeps the letter keyboard reachable through the skip link', async ({ page }) => {
    await openBuilder(page);
    await page.keyboard.press('Tab');
    const firstFocusable = await page.evaluate(() => {
      const active = document.activeElement as HTMLAnchorElement | null;
      return { href: active?.getAttribute('href') ?? '', text: (active?.textContent ?? '').trim() };
    });
    expect(firstFocusable.href).toBe('#letter-preview');

    const target = await page.evaluate(() => {
      const element = document.getElementById('letter-preview');
      return { exists: Boolean(element), tabindex: element?.getAttribute('tabindex') ?? '' };
    });
    expect(target).toEqual({ exists: true, tabindex: '-1' });
  });
});

test.describe('cover-letter: sticky preview and export placement', () => {
  test('keeps the preview and the export bar together in a sticky column', async ({ page }) => {
    await openBuilder(page);

    const placement = await page.evaluate(() => {
      const letter = document.querySelector('.cl-letter');
      const column = letter?.parentElement;
      const exportSection = document.querySelector('#export-heading')?.closest('section');
      if (!letter || !column || !exportSection) return null;
      return {
        exportInsideColumn: column.contains(exportSection),
        exportBelowLetter:
          exportSection.getBoundingClientRect().top >= letter.getBoundingClientRect().bottom - 1,
        position: getComputedStyle(column).position,
        top: getComputedStyle(column).top,
        exportIsInLeftColumn: !column.contains(exportSection),
      };
    });

    expect(placement).not.toBeNull();
    expect(placement!.exportInsideColumn).toBe(true);
    expect(placement!.exportBelowLetter).toBe(true);
    expect(placement!.position).toBe('sticky');
    // `lg:top-6`, resolved to pixels by the browser.
    expect(Number.parseFloat(placement!.top)).toBe(24);
  });

  test('the export bar follows the preview down the page while editing', async ({ page }) => {
    await openBuilder(page);

    const exportButtons = page.getByRole('button', { name: 'Print / Save as PDF' });
    await expect(exportButtons).toBeVisible();
    // Scroll to the bottom of the builder column: the export bar is still on screen.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(200);
    await expect(exportButtons).toBeInViewport();
  });
});
