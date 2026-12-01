import { Component, inject } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { ThemeService } from '../../../services/theme.service';

/**
 * "Skills by evidence tier" (DECISIONS.md D-057) — three tiers, three plain cards.
 *
 * From `lg` up the block is a two-column grid: the long "used in personal and portfolio
 * projects" tier owns the left column across both rows, and the two short tiers ("used in
 * professional employment", "present in work reviewed") stack down the right column. Below `lg`
 * all three are a `grid-cols-1` stack in DOM order, which is also the reading and keyboard order.
 *
 * The layout is pure CSS (Tailwind placement utilities on the cards), so there is nothing to
 * measure: no ResizeObserver, no `matchMedia`, no custom properties, no generated SVG frame. A
 * locale switch, a font swap or a viewport change is re-laid-out by the browser itself.
 */
@Component({
  selector: 'app-skills-evidence-tiers',
  standalone: true,
  imports: [TranslateModule],
  templateUrl: './skills-evidence-tiers.html',
  styleUrl: './skills-evidence-tiers.css',
})
export class SkillsEvidenceTiers {
  public readonly themeService = inject(ThemeService);
}
