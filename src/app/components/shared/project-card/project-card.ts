import { Component, Input, inject } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { ThemeService } from '../../../services/theme.service';
import { CvIcon } from '../atoms/cv-icon/cv-icon';
import { CvProject } from '../../../data/projects';

/**
 * One project entry: name, kind/classification, stack, one-line summary, the measurement
 * that backs it, its links, and — where verification was partial — an explicit disclosure.
 *
 * The card is deliberately strict about categories (D-055): an application, a package and a
 * playground URL are rendered with their own labels so a demo site can never read as a
 * deployed application.
 */
@Component({
  selector: 'app-project-card',
  standalone: true,
  imports: [TranslateModule, CvIcon],
  templateUrl: './project-card.html',
})
export class ProjectCard {
  public themeService = inject(ThemeService);

  @Input({ required: true }) project!: CvProject;

  /** `feature` is the homepage treatment; `row` is the compact list treatment. */
  @Input() variant: 'feature' | 'row' = 'feature';

  /**
   * The project name split on `/`, so the template can put a `<wbr>` after every slash.
   *
   * `@fetch-doctor/{core,react,shared}` is one long unbroken token; `overflow-wrap: anywhere` would
   * only break it mid-word, at an arbitrary letter. A `<wbr>` after the slash gives the browser the
   * one break point that is actually meaningful (scope / export), and nothing else.
   */
  get titleSegments(): string[] {
    return this.project.name.split('/');
  }

  measurementParams(): Record<string, string | number> {
    const evidence = this.project.evidence;
    if (!evidence) return {};
    return {
      count: evidence.count.toLocaleString('en-US'),
      command: evidence.command,
      suites: evidence.suites ?? 0,
    };
  }
}
