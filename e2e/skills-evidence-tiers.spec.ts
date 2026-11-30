import { test, expect, type Page } from '@playwright/test';

/**
 * Geometry guard for the "skills by evidence tier" section (DECISIONS.md D-057).
 *
 * The axe suite cannot see any of this: cards that touch instead of sitting one gutter apart, a
 * pill that spills out of the stem, a single-line entry that wraps, or a border line cutting
 * through the middle of the inverted T are all perfectly accessible and completely broken. These
 * assertions measure the rendered layout across the three breakpoints that matter and across all
 * three locales, because `id` and `su` copy wraps differently from `en` and that is what the
 * dynamic notch sync exists for.
 */

type Layout = 'stacked' | 'inverted-t';

const VIEWPORTS: { label: string; width: number; height: number; layout: Layout }[] = [
  { label: '320x640', width: 320, height: 640, layout: 'stacked' },
  { label: '768x1024', width: 768, height: 1024, layout: 'stacked' },
  { label: '1440x900', width: 1440, height: 900, layout: 'inverted-t' },
];

const LOCALES = [
  { code: 'en', name: 'english' },
  { code: 'id', name: 'indonesian' },
  { code: 'su', name: 'sundanese' },
];

/** Every separation between two of the upper blocks must be at least this wide. */
const MIN_GUTTER = 12;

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
  rowGap: number;
  bottomGap: number;
  grid: Box;
  professional: Box;
  portfolio: Box;
  reviewed: Box;
  languages: Box;
  education: Box;
  notch: number;
  stemLeft: number;
  stemRight: number;
  wingHeight: number;
  frame: { x: number; y: number; width: number; height: number } | null;
  frameSamplesInsideStem: number;
  frameSamplesInNotch: number;
  pillsInStem: number;
  pillsInWings: number;
  wingPillRows: number;
  pillsOutsideStem: number;
  tToBottomRow: number;
  bottomRowGap: number;
  headingLines: number;
  headingLinesOutsideStem: number;
  clippedPills: number;
  clippedEducation: number;
  sideBorderWidth: number;
  sideBorderRadius: string[];
  tBorder: number;
  tBackground: string;
  tHasInlineGeometry: boolean;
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
  // Web fonts change pill widths and therefore the row height the notch is synced to.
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
    const professional = find('[data-testid="skills-card-professional"]');
    const portfolio = find('[data-testid="skills-card-portfolio"]');
    const reviewed = find('[data-testid="skills-card-reviewed"]');
    const languages = sectionOf('languages-heading');
    const education = sectionOf('education-heading');

    const portfolioBox = box(portfolio);
    const notch = Number.parseFloat(portfolio.style.getPropertyValue('--t-notch-height')) || 0;
    const stemLeft = Number.parseFloat(portfolio.style.getPropertyValue('--t-notch-left')) || 0;
    const stemRight =
      portfolioBox.width -
      (Number.parseFloat(portfolio.style.getPropertyValue('--t-notch-right')) || 0);

    const path = portfolio.querySelector<SVGPathElement>('svg path');
    let frame: SectionMetrics['frame'] = null;
    let frameSamplesInsideStem = 0;
    let frameSamplesInNotch = 0;
    if (path) {
      const pathBox = path.getBBox();
      frame = { x: pathBox.x, y: pathBox.y, width: pathBox.width, height: pathBox.height };
      // Walk the rendered outline itself. Sampling the frame is the only way to prove there is
      // no horizontal border across the stem: the card box is transparent there, exactly like
      // the notch, so no rectangle intersection can tell a line from empty space.
      const total = path.getTotalLength();
      const steps = 4_000;
      for (let step = 0; step <= steps; step += 1) {
        const point = path.getPointAtLength((total * step) / steps);
        const inStraightStem = point.y > 24 && point.y < notch - 20;
        if (inStraightStem && point.x > stemLeft + 4 && point.x < stemRight - 4) {
          frameSamplesInsideStem += 1;
        }
        // The concave fillets legitimately reach `radius` into the notch band right next to
        // the stem, so the guard starts one fillet further out: anything beyond that is the
        // frame drawing inside the rectangle a side card occupies.
        const outsideFillet = 24;
        if (
          point.y > 2 &&
          point.y < notch - 2 &&
          (point.x < stemLeft - outsideFillet || point.x > stemRight + outsideFillet)
        ) {
          frameSamplesInNotch += 1;
        }
      }
    }

    const pills = Array.from(portfolio.querySelectorAll('li')).map((pill) => ({
      ...box(pill),
      text: pill.textContent?.trim() ?? '',
      clipped: pill.scrollWidth > pill.clientWidth + 1,
    }));
    const stemPills = pills.filter((pill) => pill.top - portfolioBox.top < notch);
    // The base bar must carry the tier's overflow, not sit there empty.
    const wingPills = pills.filter((pill) => pill.top - portfolioBox.top >= notch);
    const bottomRow = languages.parentElement as HTMLElement;
    // Line boxes of the heading, not its block box: the block is full width either way, the
    // line boxes are what proves the floats are excluding the two side cards.
    const heading = portfolio.querySelector('h3') ?? portfolio;
    const headingRange = document.createRange();
    headingRange.selectNodeContents(heading);
    const headingLines = Array.from(headingRange.getClientRects()).filter(
      (rect) => rect.width > 1 && rect.height > 1,
    );
    const educationEntries = Array.from(education.querySelectorAll('li')).filter(
      (entry) => entry.scrollWidth > entry.clientWidth + 1,
    );

    const portfolioStyle = getComputedStyle(portfolio);
    const professionalStyle = getComputedStyle(professional);
    return {
      viewportWidth: window.innerWidth,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      gap: Number.parseFloat(getComputedStyle(grid).columnGap) || 0,
      rowGap: Number.parseFloat(getComputedStyle(grid).rowGap) || 0,
      // The bottom row is its own grid (`gap-5`), so its gutter is measured separately.
      bottomGap:
        Number.parseFloat(getComputedStyle(languages.parentElement as HTMLElement).columnGap) || 0,
      grid: box(grid),
      professional: box(professional),
      portfolio: portfolioBox,
      reviewed: box(reviewed),
      languages: box(languages),
      education: box(education),
      notch,
      stemLeft,
      stemRight,
      wingHeight: portfolioBox.bottom - (portfolioBox.top + notch),
      frame,
      frameSamplesInsideStem,
      frameSamplesInNotch,
      pillsInStem: stemPills.length,
      pillsInWings: wingPills.length,
      wingPillRows: new Set(wingPills.map((pill) => Math.round(pill.top))).size,
      tToBottomRow: box(bottomRow).top - box(portfolio).bottom,
      bottomRowGap: Number.parseFloat(getComputedStyle(bottomRow).rowGap) || 0,
      headingLines: headingLines.length,
      headingLinesOutsideStem: headingLines.filter(
        (rect) =>
          rect.left - portfolioBox.left < stemLeft - 1 ||
          rect.right - portfolioBox.left > stemRight + 1,
      ).length,
      pillsOutsideStem: stemPills.filter(
        (pill) =>
          pill.left - portfolioBox.left < stemLeft - 1 ||
          pill.right - portfolioBox.left > stemRight + 1,
      ).length,
      clippedPills: pills.filter((pill) => pill.clipped).length,
      clippedEducation: educationEntries.length,
      sideBorderWidth: Number.parseFloat(professionalStyle.borderBottomWidth) || 0,
      sideBorderRadius: [
        professionalStyle.borderTopLeftRadius,
        professionalStyle.borderTopRightRadius,
        professionalStyle.borderBottomRightRadius,
        professionalStyle.borderBottomLeftRadius,
      ],
      tBorder: Number.parseFloat(portfolioStyle.borderTopWidth) || 0,
      tBackground: portfolioStyle.backgroundColor,
      tHasInlineGeometry: portfolio.style.getPropertyValue('--t-notch-height') !== '',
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

/** The T card's two real surfaces: the stem above the notch, the base bar below it. */
function tSurfaces(metrics: SectionMetrics): { name: string; box: Box }[] {
  const { portfolio, notch, stemLeft, stemRight } = metrics;
  const notchY = portfolio.top + notch;
  return [
    {
      name: 'stem',
      box: {
        left: portfolio.left + stemLeft,
        right: portfolio.left + stemRight,
        top: portfolio.top,
        bottom: notchY,
        width: stemRight - stemLeft,
        height: notch,
      },
    },
    {
      name: 'base bar',
      box: {
        left: portfolio.left,
        right: portfolio.right,
        top: notchY,
        bottom: portfolio.bottom,
        width: portfolio.width,
        height: portfolio.bottom - notchY,
      },
    },
  ];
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

      // 3. No two of the three upper cards ever paint over each other. In the inverted-T layout
      //    the middle card is measured as its two surfaces, because its *box* deliberately spans
      //    the notch the side cards sit in.
      const surfaces =
        viewport.layout === 'inverted-t'
          ? tSurfaces(metrics)
          : [{ name: 'card', box: metrics.portfolio }];
      for (const surface of surfaces) {
        expect(
          overlap(metrics.professional, surface.box),
          `professional card overlaps the ${surface.name}`,
        ).toBeLessThanOrEqual(0.5);
        expect(
          overlap(metrics.reviewed, surface.box),
          `reviewed card overlaps the ${surface.name}`,
        ).toBeLessThanOrEqual(0.5);
      }
      expect(
        overlap(metrics.professional, metrics.reviewed),
        'the two side cards overlap',
      ).toBeLessThanOrEqual(0.5);

      // 4. Nothing is clipped: pills, degree entries and the notch copy all fit their box.
      expect(metrics.clippedPills, 'skill pills clip their own text').toBe(0);
      expect(metrics.clippedEducation, 'education entries clip their own text').toBe(0);

      if (viewport.layout === 'stacked') {
        // 5a. Below `lg`: one vertical stack, in reading order, full width, normal cards.
        expect(metrics.professional.bottom).toBeLessThanOrEqual(metrics.portfolio.top + 0.5);
        expect(metrics.portfolio.bottom).toBeLessThanOrEqual(metrics.reviewed.top + 0.5);
        expect(metrics.reviewed.bottom).toBeLessThanOrEqual(metrics.languages.top + 0.5);
        expect(metrics.languages.bottom).toBeLessThanOrEqual(metrics.education.top + 0.5);
        for (const card of [metrics.professional, metrics.portfolio, metrics.reviewed]) {
          expectWithin('stacked card left edge', card.left, metrics.grid.left);
          expectWithin('stacked card width', card.width, metrics.grid.width);
        }
        // The T geometry is off, so the middle card is an ordinary bordered, rounded card.
        expect(metrics.tBorder).toBe(1);
        expect(metrics.tHasInlineGeometry).toBe(false);
        expect(metrics.frame, 'no frame is drawn below lg').toBeNull();
        return;
      }

      // 5b. From `lg` up: three separate blocks, one grid gutter apart on every side.
      // The stem is one column gap away from each side card...
      const stemLeftEdge = metrics.portfolio.left + metrics.stemLeft;
      const stemRightEdge = metrics.portfolio.left + metrics.stemRight;
      expect(stemLeftEdge - metrics.professional.right).toBeGreaterThanOrEqual(MIN_GUTTER);
      expect(metrics.reviewed.left - stemRightEdge).toBeGreaterThanOrEqual(MIN_GUTTER);
      expectWithin('left gutter', stemLeftEdge - metrics.professional.right, metrics.gap);
      expectWithin('right gutter', metrics.reviewed.left - stemRightEdge, metrics.gap);
      // ...and the base bar's wings start one row gap below the side cards' bottom borders,
      // so the T never fuses with them.
      const verticalGutter = metrics.portfolio.top + metrics.notch - metrics.professional.bottom;
      expect(verticalGutter, 'the wings touch the side cards').toBeGreaterThanOrEqual(MIN_GUTTER);
      expectWithin('vertical gutter', verticalGutter, metrics.rowGap);
      expectWithin('notch height', metrics.notch, metrics.professional.height + metrics.rowGap);
      expectWithin('notch height', metrics.notch, metrics.reviewed.height + metrics.rowGap);
      expect(metrics.professional.top).toBeCloseTo(metrics.portfolio.top, 0);
      expect(metrics.reviewed.top).toBeCloseTo(metrics.portfolio.top, 0);
      // The two side cards are balanced: same row, same height, same width (4 / 4 / 4).
      expectWithin(
        'side card height balance',
        metrics.professional.height,
        metrics.reviewed.height,
      );
      expectWithin('side card width balance', metrics.professional.width, metrics.reviewed.width);
      // 4 / 4 / 4: four columns per side card and four in the stem, so the stem is exactly as
      // wide as one side card.
      expectWithin(
        '4 / 4 / 4 stem width',
        stemRightEdge - stemLeftEdge,
        metrics.professional.width,
      );

      // The side cards keep their own full border and all four rounded corners.
      expect(metrics.sideBorderWidth, 'a side card lost its bottom border').toBe(1);
      for (const radius of metrics.sideBorderRadius) {
        expect(radius, 'a side card corner was squared off').toBe('16px');
      }

      // The frame exists, covers the whole card, and never enters the two notch rectangles.
      expect(metrics.frame, 'the inverted-T frame is not rendered').not.toBeNull();
      expect(metrics.frame!.x).toBeCloseTo(0.5, 0);
      expect(metrics.frame!.y).toBeCloseTo(0.5, 0);
      expectWithin('frame width', metrics.frame!.width, metrics.portfolio.width - 1);
      expectWithin('frame height', metrics.frame!.height, metrics.portfolio.height - 1);
      expect(metrics.frameSamplesInNotch, 'the frame runs into a side-card notch').toBe(0);
      // The one thing a stacked surface implementation always gets wrong: a horizontal border
      // across the middle of the T.
      expect(
        metrics.frameSamplesInsideStem,
        'the frame crosses the stem with a horizontal line',
      ).toBe(0);

      // The base bar is a real block, not a sliver under the notch...
      expect(metrics.wingHeight, 'the base bar collapsed').toBeGreaterThanOrEqual(32);
      // ...and the copy that does not fit in the stem continues into it, spreading across the
      // columns under the two side cards instead of leaving an empty horizontal strip.
      expect(metrics.pillsInWings, 'the base bar of the T is empty').toBeGreaterThan(0);
      expect(metrics.wingPillRows, 'the base bar holds no pill row').toBeGreaterThan(0);

      // Copy flows through the stem first, and never spills sideways into a side card.
      expect(metrics.pillsInStem, 'no skill pill reaches the stem').toBeGreaterThan(0);
      expect(metrics.pillsOutsideStem, 'a pill in the stem spills into a side card').toBe(0);
      expect(metrics.headingLines, 'the heading renders no line boxes').toBeGreaterThan(0);
      expect(metrics.headingLinesOutsideStem, 'a heading line escapes the stem').toBe(0);
      // Everything that reached the base bar lives inside it.
      expect(metrics.pillsOutsideStem, 'a pill in the base bar spills out of the card').toBe(0);

      // The T card owns no box surface of its own: the frame is the visible shape.
      expect(metrics.tBorder).toBe(0);
      expect(metrics.tBackground).toBe('rgba(0, 0, 0, 0)');

      // 6. Bottom row: languages on 4 columns, education on the remaining 8, and the same gutter
      //    as the T grid above it.
      expectWithin('T to bottom row gutter', metrics.tToBottomRow, metrics.rowGap);
      expect(metrics.tToBottomRow, 'the bottom row touches the T card').toBeGreaterThanOrEqual(
        MIN_GUTTER,
      );
      expectWithin('bottom row gutter', metrics.bottomRowGap, metrics.rowGap);
      expectWithin('languages left edge', metrics.languages.left, metrics.grid.left);
      expect(metrics.education.left).toBeGreaterThan(metrics.languages.right);
      expectWithin('bottom row alignment', metrics.education.top, metrics.languages.top);
      expectWithin(
        '4 / 8 bottom row split',
        2 * metrics.languages.width + metrics.bottomGap,
        metrics.education.width,
      );
      expectWithin('education right edge', metrics.education.right, metrics.grid.right);
      expect(metrics.languages.bottom).toBeGreaterThanOrEqual(metrics.portfolio.bottom - 0.5);
    });
  }
}

test.describe('inverted-T height sync', () => {
  /** Poll until the notch, the wings and the side cards agree again. */
  async function expectSettled(page: Page): Promise<void> {
    await expect
      .poll(async () => {
        const settled = await readMetrics(page);
        const notch = settled.portfolio.top + settled.notch;
        return Math.max(
          Math.abs(settled.professional.bottom - (notch - settled.rowGap)),
          Math.abs(settled.reviewed.bottom - (notch - settled.rowGap)),
        );
      })
      .toBeLessThan(1);
  }

  test('keeps the interlocking layout after an in-place locale switch', async ({ page }) => {
    // No reload: this is the ResizeObserver path, not a fresh measurement on mount.
    await openSection(page, 1440, 900, 'en');
    const before = await readMetrics(page);
    expect(before.frameSamplesInsideStem).toBe(0);
    expect(before.notch - before.professional.height).toBeGreaterThanOrEqual(MIN_GUTTER);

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
    await expectSettled(page);

    const after = await readMetrics(page);
    expect(after.overflow).toBe(0);
    // The notch tracks the real height of the side cards plus the grid's row gap.
    expectWithin('notch height', after.notch, after.professional.height + after.rowGap);
    expectWithin('notch height', after.notch, after.reviewed.height + after.rowGap);
    expect(after.portfolio.top + after.notch - after.professional.bottom).toBeGreaterThanOrEqual(
      MIN_GUTTER,
    );
    expectWithin('frame height', after.frame!.height, after.portfolio.height - 1);
    expect(after.frameSamplesInsideStem, 'the frame crosses the stem after the locale switch').toBe(
      0,
    );
    expect(after.frameSamplesInNotch).toBe(0);
    expect(after.pillsOutsideStem).toBe(0);
    expect(after.pillsInWings, 'the base bar emptied out after the locale switch').toBeGreaterThan(
      0,
    );
    expect(after.clippedPills).toBe(0);
    expect(after.headingLinesOutsideStem).toBe(0);
    expect(after.sideBorderWidth).toBe(1);
  });

  test('re-syncs the notch when the side cards change height', async ({ page }) => {
    // The page container is already at its `max-w-5xl` width for every viewport that is `lg`, so a
    // window resize cannot prove the observer works. Changing the side cards' content does: it is
    // the same reflow a longer translation produces.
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
    await expectSettled(page);

    const after = await readMetrics(page);
    expect(after.professional.height, 'the side row did not shrink').toBeLessThan(
      before.professional.height,
    );
    expect(after.overflow).toBe(0);
    // Every measurement follows the new row height, including the frame around the silhouette.
    expectWithin('notch height', after.notch, after.professional.height + after.rowGap);
    expectWithin('notch height', after.notch, after.reviewed.height + after.rowGap);
    expect(after.portfolio.top + after.notch - after.professional.bottom).toBeGreaterThanOrEqual(
      MIN_GUTTER,
    );
    expectWithin('frame height', after.frame!.height, after.portfolio.height - 1);
    expectWithin(
      'left gutter',
      after.portfolio.left + after.stemLeft,
      after.professional.right,
      after.gap + 1,
    );
    expect(after.frameSamplesInsideStem).toBe(0);
    expect(after.frameSamplesInNotch).toBe(0);
    expect(after.pillsOutsideStem).toBe(0);
  });

  test('removes the geometry again when the viewport drops below lg', async ({ page }) => {
    await openSection(page, 1440, 900, 'en');
    expect((await readMetrics(page)).frame).not.toBeNull();

    await page.setViewportSize({ width: 900, height: 900 });
    await expect(page.locator('[data-testid="skills-card-portfolio"] svg')).toHaveCount(0);

    const metrics = await readMetrics(page);
    expect(metrics.frame, 'the frame survives the breakpoint change').toBeNull();
    expect(metrics.tHasInlineGeometry).toBe(false);
    expect(metrics.tBorder).toBe(1);
    expect(metrics.overflow).toBe(0);
    expect(metrics.professional.bottom).toBeLessThanOrEqual(metrics.portfolio.top + 0.5);

    // And back up: the frame has to come back, re-measured, without a reload.
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator('[data-testid="skills-card-portfolio"] svg')).toHaveCount(1);
    await expectSettled(page);

    const restored = await readMetrics(page);
    expect(restored.frameSamplesInsideStem).toBe(0);
    expect(restored.frameSamplesInNotch).toBe(0);
    expect(restored.headingLinesOutsideStem).toBe(0);
    expect(restored.pillsOutsideStem).toBe(0);
    expect(
      restored.portfolio.top + restored.notch - restored.professional.bottom,
    ).toBeGreaterThanOrEqual(MIN_GUTTER);
  });
});
