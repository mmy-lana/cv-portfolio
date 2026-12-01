import { Component, OnDestroy, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { CvIcon } from '../atoms/cv-icon/cv-icon';
import { PROJECT_COUNTS } from '../../../data/projects';

/** Per-cell teardown registered on hover-in and always run on hover-out / destroy. */
type Stop = () => void;

/**
 * Game-style character-select footer that closes the CV homepage.
 *
 * Five clipped parallelogram panels overlap by 6px inside an `overflow: hidden` row. Each cell
 * waits 50 ms, then plays one unique effect:
 *   1. glass crack (stroke-dashoffset reveal) + download progress bar
 *   2. background swatch cycle through the nine theme surfaces
 *   3. eased kill-feed counter up to the project-record count over a faded content layer
 *   4. repeating corrupted-data glitch (scanline → glyph waves → CATALOG_LOADED flash)
 *   5. typewriter that erases the description and retypes a rotating line
 *
 * Every effect registers a teardown closure, which is why nothing can outlive the hover:
 * leaving runs the closures, and `ngOnDestroy` runs whatever is left plus every pending timer.
 */
@Component({
  selector: 'app-footer-grid',
  standalone: true,
  imports: [RouterLink, TranslateModule, CvIcon],
  templateUrl: './footer-grid.html',
})
export class FooterGrid implements OnDestroy {
  /** External destinations; the catalog and notes hub are exits from the CV, never gates. */
  readonly catalogUrl = 'https://portfolio.mmylana.my.id';
  readonly notesHubUrl = 'https://underthehood.mmylana.my.id';

  /**
   * Cell 3 counts up to the number of project records `/projects` actually lists — the same
   * `shortlistRecords` figure the site publishes, taken from the data module so the animation can
   * never drift away from the shortlist.
   */
  private readonly projectCount = PROJECT_COUNTS.shortlistRecords;

  /** Cell 2 cycles these nine surfaces, one every 300 ms. */
  private readonly themeSwatches = [
    '#0a1628',
    '#001a0a',
    '#1a0a00',
    '#0d0d1a',
    '#1a0a0a',
    '#001010',
    '#1a1500',
    '#0a0a1a',
    '#101a00',
  ];

  private readonly glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*<>';
  private readonly translate = inject(TranslateService);

  /** 50 ms anticipation timers, keyed by cell kind. */
  private readonly pending = new Map<string, number>();
  /** Active effect teardowns, keyed by cell kind. */
  private readonly effects = new Map<string, Stop[]>();
  /** Fire-and-forget timers (download burst) so destroy can cancel them. */
  private readonly oneShots = new Set<number>();
  /** Rotates on every hover of the notes cell. */
  private notesIndex = 0;

  private readonly reducedMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  ngOnDestroy(): void {
    for (const id of this.pending.values()) window.clearTimeout(id);
    this.pending.clear();
    for (const stops of this.effects.values()) for (const stop of stops) stop();
    this.effects.clear();
    for (const id of this.oneShots) window.clearTimeout(id);
    this.oneShots.clear();
  }

  enter(event: Event): void {
    if (this.reducedMotion) return;
    const cell = event.currentTarget as HTMLElement;
    const kind = cell.dataset['fg'] ?? '';
    if (this.pending.has(kind)) return;
    this.pending.set(
      kind,
      window.setTimeout(() => {
        this.pending.delete(kind);
        this.start(cell, kind);
      }, 50),
    );
  }

  leave(event: Event): void {
    const cell = event.currentTarget as HTMLElement;
    const kind = cell.dataset['fg'] ?? '';
    const timer = this.pending.get(kind);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      this.pending.delete(kind);
    }
    this.stop(cell, kind);
  }

  /** Cells 2-5 are anchors: Space would otherwise scroll the page instead of following them. */
  onKeydown(event: KeyboardEvent): void {
    const target = event.currentTarget as HTMLElement;
    if (target.tagName === 'BUTTON') return; // native Enter/Space already activates
    if (event.key !== ' ' && event.key !== 'Spacebar') return;
    event.preventDefault();
    (target as HTMLAnchorElement).click();
  }

  onDownloadClick(event: Event): void {
    const cell = event.currentTarget as HTMLElement;
    if (this.reducedMotion) {
      this.downloadCV();
      return;
    }
    cell.classList.add('is-burst');
    cell.classList.add('is-flash');
    this.after(150, () => this.downloadCV());
    this.after(300, () => {
      cell.classList.remove('is-burst');
      cell.classList.remove('is-flash');
    });
  }

  private start(cell: HTMLElement, kind: string): void {
    const stops: Stop[] = [];
    this.effects.set(kind, stops);
    cell.classList.add('is-active');
    if (kind === 'themes') this.runThemes(cell, stops);
    else if (kind === 'projects') this.runProjects(cell, stops);
    else if (kind === 'catalog') this.runCatalog(cell, stops);
    else if (kind === 'notes') this.runNotes(cell, stops);
    // 'download' is pure CSS: the is-active class drives the crack and the progress bar.
  }

  private stop(cell: HTMLElement, kind: string): void {
    for (const stop of this.effects.get(kind) ?? []) stop();
    this.effects.delete(kind);
    cell.classList.remove('is-active', 'is-counting', 'is-scanning', 'is-typing');
    if (kind === 'themes') cell.style.removeProperty('--theme-bg');
  }

  /** Cell 2 — cycle the surface every 300 ms, with no transition of any kind. */
  private runThemes(cell: HTMLElement, stops: Stop[]): void {
    let index = 0;
    const paint = () => {
      cell.style.setProperty('--theme-bg', this.themeSwatches[index]);
      index = (index + 1) % this.themeSwatches.length;
    };
    paint();
    const id = window.setInterval(paint, 300);
    stops.push(() => window.clearInterval(id));
    stops.push(() => cell.style.removeProperty('--theme-bg'));
  }

  /** Cell 3 — eased count up to `projectCount` over 600 ms, content dimmed behind it. */
  private runProjects(cell: HTMLElement, stops: Stop[]): void {
    const counter = cell.querySelector<HTMLElement>('.fg2-counter');
    if (!counter) return;
    cell.classList.add('is-counting');
    const started = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / 600);
      const eased = 1 - (1 - t) * (1 - t);
      counter.textContent = String(Math.round(eased * this.projectCount));
      if (t < 1) frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    stops.push(() => {
      window.cancelAnimationFrame(frame);
      cell.classList.remove('is-counting');
      counter.textContent = '0';
    });
  }

  /** Cell 4 — scanline, glyph waves, CATALOG_LOADED flash, 400 ms pause, repeat. */
  private runCatalog(cell: HTMLElement, stops: Stop[]): void {
    const name = cell.querySelector<HTMLElement>('.fg2-name');
    if (!name) return;
    const original = name.textContent ?? '';
    let timer = 0;
    let stopped = false;
    const later = (ms: number, fn: () => void) => {
      timer = window.setTimeout(() => {
        if (!stopped) fn();
      }, ms);
    };
    const wave = (index: number) => {
      name.textContent = this.scramble(original, (index + 1) / 5);
      if (index + 1 < 5) {
        later(40, () => wave(index + 1));
        return;
      }
      later(40, () => {
        name.textContent = 'CATALOG_LOADED';
        later(80, () => {
          name.textContent = original;
          cell.classList.remove('is-scanning');
          later(400, () => {
            cell.classList.add('is-scanning');
            wave(0);
          });
        });
      });
    };
    cell.classList.add('is-scanning');
    later(300, () => wave(0));
    stops.push(() => {
      stopped = true;
      window.clearTimeout(timer);
      cell.classList.remove('is-scanning');
      name.textContent = original;
    });
  }

  /** Cell 5 — erase 20 ms/char, then retype the next rotating line behind a blinking cursor. */
  private runNotes(cell: HTMLElement, stops: Stop[]): void {
    const typed = cell.querySelector<HTMLElement>('.fg2-typed');
    if (!typed) return;
    const original = typed.textContent ?? '';
    const lines = this.translate.instant('footer_grid.notes.alts') as unknown as string[];
    const target =
      Array.isArray(lines) && lines.length ? lines[this.notesIndex % lines.length] : original;
    this.notesIndex += 1;

    let timer = 0;
    let stopped = false;
    const later = (fn: () => void) => {
      timer = window.setTimeout(() => {
        if (!stopped) fn();
      }, 20);
    };
    const typeOut = (index: number) => {
      typed.textContent = target.slice(0, index);
      if (index < target.length) later(() => typeOut(index + 1));
      else cell.classList.remove('is-typing');
    };
    const erase = (text: string) => {
      typed.textContent = text;
      if (text.length === 0) typeOut(1);
      else later(() => erase(text.slice(0, -1)));
    };

    cell.classList.add('is-typing');
    erase(original.slice(0, -1));
    stops.push(() => {
      stopped = true;
      window.clearTimeout(timer);
      typed.textContent = original;
      cell.classList.remove('is-typing');
    });
  }

  /** Replaces the leading `ratio` share of non-space characters with noise. */
  private scramble(text: string, ratio: number): string {
    return [...text]
      .map((char, index) =>
        char !== ' ' && index / text.length < ratio
          ? this.glyphs[Math.floor(Math.random() * this.glyphs.length)]
          : char,
      )
      .join('');
  }

  private after(ms: number, fn: () => void): void {
    const id = window.setTimeout(() => {
      this.oneShots.delete(id);
      fn();
    }, ms);
    this.oneShots.add(id);
  }

  private downloadCV(): void {
    const link = document.createElement('a');
    link.href = 'assets/cv/CV_Muhammad_Maulana_Yusuf.pdf';
    link.download = 'CV_Muhammad_Maulana_Yusuf.pdf';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  }
}
