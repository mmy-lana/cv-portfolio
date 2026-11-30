import { Component, inject } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { ThemeService } from '../../../services/theme.service';
import { CvIcon } from '../atoms/cv-icon/cv-icon';

/**
 * The availability line required by DECISIONS.md D-046.
 *
 * Guardrails this component must keep: no expected contract end date, no relocation or
 * visa/work-authorisation claim, and no promise of immediate availability. The wording
 * lives in the i18n files (`availability.*`) so all three locales stay in parity.
 */
@Component({
  selector: 'app-availability-banner',
  standalone: true,
  imports: [TranslateModule, CvIcon],
  templateUrl: './availability-banner.html',
})
export class AvailabilityBanner {
  public themeService = inject(ThemeService);
}
