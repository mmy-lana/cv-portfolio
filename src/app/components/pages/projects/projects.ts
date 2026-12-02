import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { ThemeService } from '../../../services/theme.service';
import { CvIcon } from '../../shared/atoms/cv-icon/cv-icon';
import { DownloadCvBtnComponent } from '../../shared/atoms/download-cv-btn/download-cv-btn';
import { ProjectCard } from '../../shared/project-card/project-card';
import {
  CV_PROJECTS,
  FLAGSHIP_PROJECTS,
  PROJECT_COUNTS,
  SUPPORTING_PROJECTS,
} from '../../../data/projects';

/**
 * The shareable project destination at `/projects` (DECISIONS.md D-052).
 *
 * Structure is copied from `SHORTLIST.md` as revised and never re-ranked (D-056): three flagships
 * (one live application, one published package, one published CLI) and six supporting live
 * applications. Every count below is computed from `data/projects.ts` (D-055).
 *
 * The flagships share one section on purpose. With one project per kind, three single-card sections
 * would be three headings for three cards, and a two-column grid would leave a visible hole next to
 * the lone application; the card's own kind badge already states which is which.
 */
@Component({
  selector: 'app-projects-page',
  standalone: true,
  imports: [RouterLink, TranslateModule, CvIcon, DownloadCvBtnComponent, ProjectCard],
  templateUrl: './projects.html',
})
export class ProjectsPage {
  public themeService = inject(ThemeService);

  readonly flagshipProjects = FLAGSHIP_PROJECTS;
  readonly supportingProjects = SUPPORTING_PROJECTS;
  readonly counts = PROJECT_COUNTS;
  readonly totalEntries = CV_PROJECTS.length;
}
