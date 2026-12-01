import {
  AfterViewInit,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';

/**
 * Themes teaser shown above the CV download block on the canonical homepage.
 *
 * Purpose: the visitor's first signal that this is not only a CV but also a demonstration of
 * frontend craft. Wording lives in the i18n files (`themes_teaser.*`) so all three locales stay
 * in parity.
 *
 * Motion contract (deliberately narrow): the entrance is a one-shot opacity + translateY reveal
 * driven by a single IntersectionObserver; the only always-on animation is the eyebrow dot's
 * opacity pulse; hover states move transforms and border colours only. No animation library, no
 * layout-triggering properties, and `prefers-reduced-motion: reduce` starts the section visible
 * without ever observing.
 */
@Component({
  selector: 'app-themes-teaser',
  standalone: true,
  imports: [RouterLink, TranslateModule],
  templateUrl: './themes-teaser.html',
})
export class ThemesTeaser implements AfterViewInit, OnDestroy {
  private readonly root = viewChild.required<ElementRef<HTMLElement>>('teaserRoot');
  private readonly ngZone = inject(NgZone);

  /** Flips to true exactly once; the `is-visible` class then triggers the CSS animations. */
  readonly isVisible = signal(false);

  private observer?: IntersectionObserver;

  ngAfterViewInit(): void {
    // Reduced motion (and very old browsers without IO): reveal immediately, never animate.
    if (
      typeof IntersectionObserver === 'undefined' ||
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      this.isVisible.set(true);
      return;
    }

    this.observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        // The callback runs outside the Angular zone; re-enter it so the signal write is
        // picked up by change detection (same pattern as the sidebar scroll-spy).
        this.ngZone.run(() => this.isVisible.set(true));
        this.disconnect();
      },
      { threshold: 0.15 },
    );

    this.observer.observe(this.root().nativeElement);
  }

  ngOnDestroy(): void {
    this.disconnect();
  }

  private disconnect(): void {
    this.observer?.disconnect();
    this.observer = undefined;
  }
}
