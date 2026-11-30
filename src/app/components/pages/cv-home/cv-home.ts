import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { ThemeService } from '../../../services/theme.service';
import { CvIcon } from '../../shared/atoms/cv-icon/cv-icon';
import { CvLogoComponent } from '../../shared/atoms/cv-logo/cv-logo';
import { DownloadCvBtnComponent } from '../../shared/atoms/download-cv-btn/download-cv-btn';
import { LanguageToggleComponent } from '../../shared/atoms/language-toggle/language-toggle';
import { ThemeModeToggleComponent } from '../../shared/atoms/theme-mode-toggle/theme-mode-toggle';
import { AvailabilityBanner } from '../../shared/availability-banner/availability-banner';
import { CvExperienceCard } from '../../shared/cv-experience-card/cv-experience-card';
import { ProjectCard } from '../../shared/project-card/project-card';
import { ThemesTeaser } from '../../shared/themes-teaser/themes-teaser';
import { FooterGrid } from '../../shared/footer-grid/footer-grid';
import { CV_PROJECTS, FLAGSHIP_PROJECTS, PROJECT_COUNTS } from '../../../data/projects';

/**
 * The canonical CV homepage served at `/` (DECISIONS.md D-050).
 *
 * Content order follows `STAGE_3_WEBSITE_STRATEGY.md` §4.2: identity → summary →
 * availability → selected work → experience → skills → CV download → secondary links.
 * Every piece of wording comes from the i18n files (`CV_CONTENT.md` v3), and every
 * count is derived from `data/projects.ts` rather than typed into a template.
 */
@Component({
  selector: 'app-cv-home',
  standalone: true,
  imports: [
    RouterLink,
    TranslateModule,
    CvIcon,
    CvLogoComponent,
    DownloadCvBtnComponent,
    LanguageToggleComponent,
    ThemeModeToggleComponent,
    AvailabilityBanner,
    CvExperienceCard,
    ProjectCard,
    ThemesTeaser,
    FooterGrid,
  ],
  templateUrl: './cv-home.html',
})
export class CvHome {
  public themeService = inject(ThemeService);

  readonly visibleProjects = FLAGSHIP_PROJECTS;
  readonly counts = PROJECT_COUNTS;
  readonly totalEntries = CV_PROJECTS.length;

  /** Rendered in order; each key maps to `skills_tiers.<key>.label` and `.items`. */
  readonly skillTiers = ['professional', 'portfolio', 'not_claimed'] as const;
}
