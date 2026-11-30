import {
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { ThemeService } from '../../../services/theme.service';
import { buildInvertedTPath } from './inverted-t-geometry';

/** Tailwind's `lg` breakpoint: at and above it the three cards form the inverted T. */
const INVERTED_T_QUERY = '(min-width: 1024px)';

/** Custom properties the float spacers, the frame and the pill max-width are sized from. */
const NOTCH_PROPERTIES = [
  '--t-notch-left',
  '--t-notch-right',
  '--t-notch-height',
  '--t-notch-stem',
] as const;

/**
 * "Skills by evidence tier" (DECISIONS.md D-057) — three tiers rendered as one silhouette.
 *
 * From `lg` up the grid is 12 columns split 4 / 4 / 4: "used in professional employment" owns
 * columns 1-4, "present in work reviewed" owns 9-12, and the much longer "used in personal and
 * portfolio projects" card spans all 12 columns over two rows. That card is an inverted T whose
 * stem sits exactly between the two side cards and whose base bar runs under them — the tier's
 * copy fills the stem and the remainder flows into that full-width bar.
 *
 * All three blocks stay separate: the stem is one column gap away from each side card, and the
 * base bar's wings start one row gap below the side cards' bottom borders, so the T reads as an
 * interlocking piece rather than as a fused block. Both side cards keep their own border and all
 * four rounded corners.
 *
 * How the silhouette is produced:
 * - **Content flow** — two `aria-hidden` float spacers pinned to the notch rectangle push the
 *   heading and the skill pills into the stem; once the floats end, the same inline content
 *   reflows across the full width. Plain line boxes wrap around floats, which is why the pills
 *   are `inline-block` here rather than a flex row.
 * - **Frame** — one stroked `<path>` (see `inverted-t-geometry.ts`) filled with the card surface
 *   and stroked with the card border, so there is no horizontal border line across the middle of
 *   the T and no seam between a stem surface and a base surface.
 * - **Height sync** — a `ResizeObserver` mirrors the real height of the two side cards plus the
 *   grid's row gap into `--t-notch-*`, so `en` / `id` / `su` copy that wraps differently still
 *   lines up exactly instead of relying on hardcoded pixel heights.
 *
 * Below `lg` none of that geometry applies: the CSS media query is the only switch, so the five
 * cards are a plain `grid-cols-1` stack in DOM order and keyboard order.
 *
 * The project runs Angular's zoneless change detection, so signal writes from the observer
 * callbacks schedule their own re-render.
 */
@Component({
  selector: 'app-skills-evidence-tiers',
  standalone: true,
  imports: [TranslateModule],
  templateUrl: './skills-evidence-tiers.html',
  styleUrl: './skills-evidence-tiers.css',
})
export class SkillsEvidenceTiers implements OnDestroy {
  public readonly themeService = inject(ThemeService);

  private readonly grid = viewChild.required<ElementRef<HTMLElement>>('tiersGrid');
  private readonly startCard = viewChild.required<ElementRef<HTMLElement>>('professionalCard');
  private readonly endCard = viewChild.required<ElementRef<HTMLElement>>('reviewedCard');
  private readonly tCard = viewChild.required<ElementRef<HTMLElement>>('portfolioCard');

  /** `d` of the continuous frame; empty until a usable measurement exists. */
  readonly framePath = signal('');

  /** Set once the frame geometry is applied; reveals the inverted-T card in `lg`. */
  readonly invertedTReady = signal(false);

  private resizeObserver?: ResizeObserver;
  private viewportQuery?: MediaQueryList;
  private measureHandle: number | null = null;
  private spacerKey = '';
  private geometryKey = '';

  constructor() {
    afterNextRender(() => {
      this.measure();
      this.observe();
    });
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = undefined;
    this.viewportQuery?.removeEventListener('change', this.scheduleMeasure);
    this.viewportQuery = undefined;
    if (this.measureHandle !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.measureHandle);
    }
    this.measureHandle = null;
  }

  /**
   * Measurement changes layout (spacer sizes, frame height), so it must not run inside the
   * observer callback itself: writing there makes the observed boxes resize again in the same
   * frame, which the browser reports as a "ResizeObserver loop" error. Deferring to the next
   * animation frame keeps the write out of that frame's delivery step.
   */
  private readonly scheduleMeasure = (): void => {
    if (this.measureHandle !== null || typeof requestAnimationFrame !== 'function') return;
    this.measureHandle = requestAnimationFrame(() => {
      this.measureHandle = null;
      this.measure();
    });
  };

  private observe(): void {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.viewportQuery = window.matchMedia(INVERTED_T_QUERY);
      this.viewportQuery.addEventListener('change', this.scheduleMeasure);
    }
    if (typeof ResizeObserver === 'undefined') return;
    // One observer for all three cards: any of them changing height (a locale switch, a font
    // swap, a viewport change) invalidates the notch geometry.
    this.resizeObserver = new ResizeObserver(this.scheduleMeasure);
    this.resizeObserver.observe(this.grid().nativeElement);
    this.resizeObserver.observe(this.startCard().nativeElement);
    this.resizeObserver.observe(this.endCard().nativeElement);
  }

  private measure(): void {
    const gridElement = this.grid().nativeElement;
    const startElement = this.startCard().nativeElement;
    const endElement = this.endCard().nativeElement;
    const tElement = this.tCard().nativeElement;

    if (!this.invertedTApplies()) {
      this.reset(tElement);
      return;
    }

    const cardRect = tElement.getBoundingClientRect();
    const startRect = startElement.getBoundingClientRect();
    const endRect = endElement.getBoundingClientRect();
    if (cardRect.width < 1 || startRect.width < 1 || endRect.width < 1) return;

    // The stem is exactly the two gutters plus the columns between the side cards, so it is
    // derived from the real boxes instead of from a hardcoded column width.
    const gridStyle = getComputedStyle(gridElement);
    const columnGap = Number.parseFloat(gridStyle.columnGap) || 0;
    const rowGap = Number.parseFloat(gridStyle.rowGap) || 0;
    const cardStyle = getComputedStyle(tElement);
    const stemLeft = startRect.right - cardRect.left + columnGap;
    const stemRight = endRect.left - cardRect.left - columnGap;
    // Both side cards stretch to the same grid row, so this is the row height in either case;
    // `max` only guards against a stale measurement order. The wings start one full row gap
    // below that row, which is what keeps the T card's base bar a separate block instead of
    // touching the two side cards above it.
    const sideRowHeight = Math.max(startRect.height, endRect.height);
    const notchHeight = sideRowHeight + rowGap;
    // Spacers are rounded *outwards*: the exclusion rectangle may never be a hair narrower than
    // the notch, or a pill would poke into one of the side cards.
    const spacerLeft = Math.ceil(stemLeft);
    const spacerRight = Math.ceil(cardRect.width - stemRight);
    const spacerHeight = Math.ceil(notchHeight);
    const paddingInline =
      (Number.parseFloat(cardStyle.paddingLeft) || 0) +
      (Number.parseFloat(cardStyle.paddingRight) || 0);
    // How wide a line box inside the stem is. A pill wider than this can never be placed on a
    // stem line, so it — and every pill after it — would be pushed below the floats instead of
    // flowing through the stem; the stylesheet caps the pills at this width minus their gap.
    const cardContentWidth = cardRect.width - paddingInline;
    const stemWidth = Math.max(0, Math.floor(cardContentWidth - spacerLeft - spacerRight));

    const spacerKey = `${spacerLeft}|${spacerRight}|${spacerHeight}|${stemWidth}`;
    if (spacerKey !== this.spacerKey) {
      tElement.style.setProperty('--t-notch-left', `${spacerLeft}px`);
      tElement.style.setProperty('--t-notch-right', `${spacerRight}px`);
      tElement.style.setProperty('--t-notch-height', `${spacerHeight}px`);
      tElement.style.setProperty('--t-notch-stem', `${stemWidth}px`);
      this.spacerKey = spacerKey;
    }

    // Read the height back *after* the spacers are in place: the read flushes layout, so the
    // frame is generated for the final height in the same pass instead of on a second frame.
    const cardHeight = tElement.getBoundingClientRect().height;
    const geometryKey = `${spacerKey}|${Math.round(cardHeight)}|${Math.round(cardRect.width)}`;
    if (geometryKey === this.geometryKey && this.invertedTReady()) return;
    this.geometryKey = geometryKey;

    this.framePath.set(
      buildInvertedTPath({
        width: cardRect.width,
        height: cardHeight,
        // Whole pixels for the stem and the notch: the path puts the stroke centre on a half
        // pixel, so a 1px border lands on exactly one device pixel instead of being blended
        // across two, and it lines up with the rounded spacer widths the copy flows inside.
        stemLeft: spacerLeft,
        stemRight: Math.round(cardRect.width - spacerRight),
        notchHeight: spacerHeight,
      }),
    );
    this.invertedTReady.set(true);
  }

  /** Drops every trace of the inverted T so the `lg`-only CSS has nothing to apply. */
  private reset(tElement: HTMLElement): void {
    for (const property of NOTCH_PROPERTIES) tElement.style.removeProperty(property);
    this.spacerKey = '';
    this.geometryKey = '';
    if (this.invertedTReady()) this.invertedTReady.set(false);
    if (this.framePath()) this.framePath.set('');
  }

  private invertedTApplies(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(INVERTED_T_QUERY).matches;
  }
}
