import { test, expect, type Page } from '@playwright/test';

/**
 * Layout guard for the "skills by evidence tier" section (DECISIONS.md D-057).
 *
 * From `lg` up the three cards are a two-column grid: the long "personal and portfolio projects"
 * tier owns the left column across both rows, and the two short tiers stack down the right. Below
 * `lg` they are a plain stack in DOM order. The axe suite cannot see any of that — cards that
 * overlap, a pill that escapes its card, a column that collapses, or a right-hand card that drifts
 * out of alignment are all perfectly accessible and completely broken.
 *
 * The layout is CSS-only (Tailwind placement utilities), so these assertions are the only place
 * the contract exists. They run across the three breakpoints that matter and all three locales,
 * because `id` and `su` copy wraps differently from `en`.
 */

type Layout = 'stacked' | 'two-column';

const VIEWPORTS: { label: string; width: number; height: number; layout: Layout }[] = [
  { label: '320x640', width: 320, height: 640, layout: 'stacked' },
  { label: '768x1024', width: 768, height: 1024, layout: 'stacked' },
  { label: '1440x900', width: 1440, height: 900, layout: 'two-column' },
];

const LOCALES = [
  { code: 'en', name: 'english' },
  { code: 'id', name: 'indonesian' },
  { code: 'su', name: 'sundanese' },
];

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

interface SectionMetrics {
  viewportWidth: number;
  overflow: number;
  gap: number;
  grid: Box;
  professional: Box;
  portfolio: Box;
  reviewed: Box;
  languages: Box;
  education: Box;
  pillsOutsideCard: number;
  clippedPills: number;
  clippedEducation: number;
  cardBorder: number[];
  cardRadius: string[];
  cardBackground: string[];
  inlineGeometry: number;
  svgCount: number;
  bottomRowTop: number;
  bottomGap: number;
}

/** Scroll the whole document so every `@defer (on viewport)` block has rendered. */
async function renderWholePage(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const step = Math.max(200, Math.floor(window.innerHeight / 2));
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
    window.scrollTo(0, 0);
  });
  // Web fonts change pill widths and therefore how many rows a list takes.
  await page.evaluate(() => document.fonts?.ready);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

async function openSection(page: Page, width: number, height: number, lang: string): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.addInitScript((seed) => {
    window.localStorage.setItem('preferred-lang', seed);
    window.localStorage.setItem('preferred-mode', 'light');
  }, lang);
  await page.goto('/');
  await expect(page.locator('#skills-heading')).toBeAttached({ timeout: 15_000 });
  await renderWholePage(page);
}

async function readMetrics(page: Page): Promise<SectionMetrics> {
  return page.evaluate(() => {
    const box = (element: Element): Box => {
      const rect = element.getBoundingClientRect();
      return {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
      };
    };
    const find = (selector: string): HTMLElement => {
      const element = document.querySelector<HTMLElement>(selector);
      if (!element) throw new Error(`missing ${selector}`);
      return element;
    };
    const sectionOf = (headingId: string): HTMLElement => {
      const section = find(`#${headingId}`).closest('section');
      if (!section) throw new Error(`no section for #${headingId}`);
      return section;
    };

    const grid = find('[data-testid="skills-grid"]');
    const cards = [
      find('[data-testid="skills-card-professional"]'),
      find('[data-testid="skills-card-portfolio"]'),
      find('[data-testid="skills-card-reviewed"]'),
    ];
    const [professional, portfolio, reviewed] = cards;
    const languages = sectionOf('languages-heading');
    const education = sectionOf('education-heading');

    // A pill belongs to the card that owns it; it must stay inside that card's padding box.
    let pillsOutsideCard = 0;
    let clippedPills = 0;
    for (const card of cards) {
      const cardBox = card.getBoundingClientRect();
      const style = getComputedStyle(card);
      const innerLeft = cardBox.left + Number.parseFloat(style.paddingLeft);
      const innerRight = cardBox.right - Number.parseFloat(style.paddingRight);
      for (const pill of Array.from(card.querySelectorAll('li'))) {
        const pillBox = pill.getBoundingClientRect();
        if (pillBox.left < innerLeft - 1.5 || pillBox.right > innerRight + 1.5) {
          pillsOutsideCard += 1;
        }
        if (pillBox.left < cardBox.left - 1.5 || pillBox.right > cardBox.right + 1.5) {
          pillsOutsideCard += 1;
        }
        if (pill.scrollWidth > pill.clientWidth + 1) clippedPills += 1;
      }
    }

    const educationEntries = Array.from(education.querySelectorAll('li')).filter(
      (entry) => entry.scrollWidth > entry.clientWidth + 1,
    );

    const styles = cards.map((card) => getComputedStyle(card));
    return {
      viewportWidth: window.innerWidth,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      gap: Number.parseFloat(getComputedStyle(grid).columnGap) || 0,
      grid: box(grid),
      professional: box(professional),
      portfolio: box(portfolio),
      reviewed: box(reviewed),
      languages: box(languages),
      education: box(education),
      pillsOutsideCard,
      clippedPills,
      clippedEducation: educationEntries.length,
      cardBorder: styles.map((style) => Number.parseFloat(style.borderTopWidth) || 0),
      cardRadius: styles.map((style) => style.borderTopLeftRadius),
      cardBackground: styles.map((style) => style.backgroundColor),
      inlineGeometry: cards.filter(
        (card) => card.getAttribute('style') || card.hasAttribute('data-t-notch'),
      ).length,
      svgCount: grid.querySelectorAll('svg').length,
      bottomRowTop: box(languages.parentElement as HTMLElement).top,
      bottomGap:
        Number.parseFloat(getComputedStyle(languages.parentElement as HTMLElement).rowGap) || 0,
    };
  });
}

/** Assert two measured lengths agree within `tolerance` pixels (a ceiling, not an equality). */
function expectWithin(label: string, actual: number, expected: number, tolerance = 1): void {
  expect(Math.abs(actual - expected), `${label}: ${actual} vs ${expected}`).toBeLessThanOrEqual(
    tolerance,
  );
}

/** Intersection area of two boxes, zero when they only touch. */
function overlap(a: Box, b: Box): number {
  const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return Math.max(0, width) * Math.max(0, height);
}

for (const viewport of VIEWPORTS) {
  for (const locale of LOCALES) {
    test(`evidence tiers at ${viewport.label} (${locale.name}) keep their layout`, async ({
      page,
    }) => {
      await openSection(page, viewport.width, viewport.height, locale.code);
      const metrics = await readMetrics(page);

      // 1. The section never sideways-scrolls the document.
      expect(metrics.overflow, 'document scrolls horizontally').toBe(0);

      // 2. DOM order is the reading order and the keyboard order, whatever the layout.
      const domOrder = await page.evaluate(() => {
        const anchors: (Element | null)[] = [
          document.querySelector('[data-testid="skills-card-professional"]'),
          document.querySelector('[data-testid="skills-card-portfolio"]'),
          document.querySelector('[data-testid="skills-card-reviewed"]'),
          document.getElementById('languages-heading')?.closest('section') ?? null,
          document.getElementById('education-heading')?.closest('section') ?? null,
        ];
        for (let index = 1; index < anchors.length; index += 1) {
          const previous = anchors[index - 1];
          const current = anchors[index];
          if (!previous || !current) return `missing anchor ${index}`;
          const relation = previous.compareDocumentPosition(current);
          if (!(relation & Node.DOCUMENT_POSITION_FOLLOWING)) {
            return `anchor ${index} does not follow anchor ${index - 1}`;
          }
        }
        return 'ok';
      });
      expect(domOrder).toBe('ok');

      // 3. The three cards never paint over each other — in either layout.
      expect(overlap(metrics.professional, metrics.portfolio), 'professional/card overlap').toBe(0);
      expect(overlap(metrics.portfolio, metrics.reviewed), 'reviewed/card overlap').toBe(0);
      expect(overlap(metrics.professional, metrics.reviewed), 'the two right cards overlap').toBe(
        0,
      );

      // 4. Nothing is clipped, and no pill escapes the card that owns it.
      expect(metrics.clippedPills, 'skill pills clip their own text').toBe(0);
      expect(metrics.clippedEducation, 'education entries clip their own text').toBe(0);
      expect(metrics.pillsOutsideCard, 'a skill pill escapes its card').toBe(0);

      // 5. The measurement scaffolding is gone: no SVG silhouette, no inline geometry.
      expect(metrics.svgCount, 'an SVG frame is still rendered').toBe(0);
      expect(metrics.inlineGeometry, 'a card still carries measured custom properties').toBe(0);

      // 6. Every card is a real card in both layouts: 1px border, 16px radius, own surface.
      for (const border of metrics.cardBorder) expect(border, 'a card lost its border').toBe(1);
      for (const radius of metrics.cardRadius) {
        expect(radius, 'a card corner was squared off').toBe('16px');
      }
      expect(new Set(metrics.cardBackground).size, 'cards disagree on their surface').toBe(1);

      if (viewport.layout === 'stacked') {
        // 7a. Below `lg`: one vertical stack, in reading order, full width.
        expect(metrics.professional.bottom).toBeLessThanOrEqual(metrics.portfolio.top + 0.5);
        expect(metrics.portfolio.bottom).toBeLessThanOrEqual(metrics.reviewed.top + 0.5);
        expect(metrics.reviewed.bottom).toBeLessThanOrEqual(metrics.languages.top + 0.5);
        expect(metrics.languages.bottom).toBeLessThanOrEqual(metrics.education.top + 0.5);
        for (const card of [metrics.professional, metrics.portfolio, metrics.reviewed]) {
          expectWithin('stacked card left edge', card.left, metrics.grid.left);
          expectWithin('stacked card width', card.width, metrics.grid.width);
        }
        return;
      }

      // 7b. From `lg` up: two columns of equal width, one gutter apart.
      expectWithin('two equal columns', metrics.professional.width, metrics.portfolio.width);
      expectWithin(
        'column width from the grid',
        metrics.professional.width * 2 + metrics.gap,
        metrics.grid.width,
      );
      // The professional tier is the first card a reader meets, so it owns the top-left cell.
      expectWithin('professional is top-left', metrics.professional.left, metrics.grid.left);
      expectWithin('professional top edge', metrics.professional.top, metrics.grid.top);
      expectWithin('left column left edge', metrics.reviewed.left, metrics.grid.left);
      expectWithin('right column right edge', metrics.portfolio.right, metrics.grid.right);
      expectWithin(
        'column gutter',
        metrics.portfolio.left - metrics.professional.right,
        metrics.gap,
      );

      // The long tier owns the right column across both rows...
      expectWithin('portfolio spans row 1', metrics.portfolio.top, metrics.professional.top);
      expectWithin('portfolio spans row 2', metrics.portfolio.bottom, metrics.reviewed.bottom);
      expect(metrics.portfolio.height, 'the spanning card is not the tall one').toBeGreaterThan(
        metrics.professional.height,
      );

      // ...and the two short tiers stack down the left column without touching.
      expect(
        metrics.reviewed.top - metrics.professional.bottom,
        'the two left-hand cards touch',
      ).toBeGreaterThanOrEqual(12);
      expectWithin('left column row gap', metrics.reviewed.top - metrics.professional.bottom, 16);

      // 8. The bottom row keeps its 4 / 8 split and the section's gutter.
      expect(metrics.bottomRowTop - metrics.portfolio.bottom, 'bottom row touches the grid').toBe(
        metrics.bottomGap,
      );
      expectWithin('languages left edge', metrics.languages.left, metrics.grid.left);
      expect(metrics.education.left).toBeGreaterThan(metrics.languages.right);
      expect(metrics.languages.bottom).toBeGreaterThanOrEqual(metrics.portfolio.bottom - 0.5);
    });
  }
}

test.describe('two-column grid without reloads', () => {
  async function expectNoOverflow(page: Page): Promise<void> {
    await expect.poll(async () => (await readMetrics(page)).overflow).toBe(0);
  }

  test('keeps the grid after an in-place locale switch', async ({ page }) => {
    await openSection(page, 1440, 900, 'en');
    const before = await readMetrics(page);
    expectWithin('column gutter', before.portfolio.left - before.professional.right, before.gap);

    await page.locator('app-language-toggle button').first().click();
    await page
      .locator('app-language-toggle [role="menuitem"]')
      .filter({ hasText: 'Bahasa Indonesia' })
      .first()
      .click();
    await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe('id');
    // The lang attribute flips synchronously, but the copy arrives with the JSON bundle; wait for
    // the re-rendered label before measuring anything (`innerText` reflects the uppercase CSS).
    await expect
      .poll(async () =>
        (
          await page.locator('[data-testid="skills-card-professional"] h3').innerText()
        ).toLowerCase(),
      )
      .toContain('dipakai dalam pekerjaan profesional');

    await expectNoOverflow(page);
    const after = await readMetrics(page);
    expectWithin('two equal columns', after.professional.width, after.portfolio.width);
    expectWithin('column gutter', after.portfolio.left - after.professional.right, after.gap);
    expectWithin('portfolio spans row 1', after.portfolio.top, after.professional.top);
    expectWithin('portfolio spans row 2', after.portfolio.bottom, after.reviewed.bottom);
    expect(after.clippedPills, 'pills clip after the locale switch').toBe(0);
    expect(after.pillsOutsideCard).toBe(0);
    expect(after.overflow).toBe(0);
  });

  test('collapses to one column below lg and restores the grid above it', async ({ page }) => {
    await openSection(page, 1440, 900, 'en');
    const wide = await readMetrics(page);
    expectWithin('column gutter', wide.portfolio.left - wide.professional.right, wide.gap);

    await page.setViewportSize({ width: 900, height: 900 });
    await expectNoOverflow(page);
    const narrow = await readMetrics(page);
    expect(narrow.professional.bottom, 'the stack overlaps at 900px').toBeLessThanOrEqual(
      narrow.portfolio.top + 0.5,
    );
    expect(narrow.portfolio.bottom).toBeLessThanOrEqual(narrow.reviewed.top + 0.5);
    for (const card of [narrow.professional, narrow.portfolio, narrow.reviewed]) {
      expectWithin('stacked card width', card.width, narrow.grid.width);
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await expectNoOverflow(page);
    const restored = await readMetrics(page);
    expectWithin(
      'column gutter',
      restored.portfolio.left - restored.professional.right,
      restored.gap,
    );
    expectWithin('portfolio spans row 2', restored.portfolio.bottom, restored.reviewed.bottom);
    expect(restored.pillsOutsideCard).toBe(0);
    expect(restored.svgCount).toBe(0);
  });

  test('survives the side cards shrinking without re-measuring anything', async ({ page }) => {
    await openSection(page, 1440, 900, 'en');
    const before = await readMetrics(page);

    await page.evaluate(() => {
      for (const card of ['professional', 'reviewed']) {
        const pills = document.querySelectorAll(`[data-testid="skills-card-${card}"] li`);
        pills.forEach((pill, index) => {
          if (index > 0) pill.remove();
        });
      }
    });

    const after = await readMetrics(page);
    expect(after.professional.height, 'the left card did not shrink').toBeLessThan(
      before.professional.height,
    );
    // The long card still spans both rows, whatever the other column does.
    expectWithin('portfolio spans row 1', after.portfolio.top, after.professional.top);
    expectWithin('portfolio spans row 2', after.portfolio.bottom, after.reviewed.bottom);
    expect(after.overflow).toBe(0);
    expect(after.pillsOutsideCard).toBe(0);
  });
});
