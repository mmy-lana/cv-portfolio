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
  LISTED_PROJECTS,
  PROJECT_COUNTS,
  SUPPORTING_PROJECTS,
} from '../../../data/projects';

/**
 * The shareable project destination at `/projects` (DECISIONS.md D-052).
 *
 * Structure is copied from `SHORTLIST.md` and never re-ranked (D-056): two flagship
 * applications plus one flagship package, seven supporting live applications, and one
 * listed-only package. Every count below is computed from `data/projects.ts` (D-055).
 */
@Component({
  selector: 'app-projects-page',
  standalone: true,
  imports: [RouterLink, TranslateModule, CvIcon, DownloadCvBtnComponent, ProjectCard],
  templateUrl: './projects.html',
})
export class ProjectsPage {
  public themeService = inject(ThemeService);

  readonly flagshipApplications = FLAGSHIP_PROJECTS.filter(
    (project) => project.kind === 'application',
  );
  readonly flagshipPackages = FLAGSHIP_PROJECTS.filter((project) => project.kind === 'package');
  readonly supportingProjects = SUPPORTING_PROJECTS;
  readonly listedProjects = LISTED_PROJECTS;
  readonly counts = PROJECT_COUNTS;
  readonly totalEntries = CV_PROJECTS.length;
}
