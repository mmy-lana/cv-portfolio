import { TestBed } from '@angular/core/testing';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { SkillsEvidenceTiers } from './skills-evidence-tiers';

/**
 * DOM-level contract of the evidence-tier section. The geometry itself is covered by
 * `inverted-t-geometry.spec.ts` and by the Playwright suite (`e2e/skills-evidence-tiers.spec.ts`),
 * which is the only place a real layout exists.
 */
const TRANSLATIONS = {
  skills_tiers: {
    professional: { label: 'Used in professional employment', items: ['Angular', 'React'] },
    portfolio: { label: 'Used in personal and portfolio projects', items: ['Vue 3', 'Svelte 5'] },
    not_claimed: {
      label: 'Present in work reviewed, not claimed as personal experience',
      items: ['Supabase'],
    },
  },
};

describe('SkillsEvidenceTiers', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [SkillsEvidenceTiers],
      providers: [provideTranslateService({ fallbackLang: 'en' })],
    });
    TestBed.inject(TranslateService).setTranslation('en', TRANSLATIONS);
  });

  afterEach(() => localStorage.clear());

  async function create(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(SkillsEvidenceTiers);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders the three tiers in reading order', async () => {
    const host = await create();
    const cards = Array.from(host.querySelectorAll('[data-testid^="skills-card-"]'));

    expect(cards.map((card) => card.getAttribute('data-testid'))).toEqual([
      'skills-card-professional',
      'skills-card-portfolio',
      'skills-card-reviewed',
    ]);
    expect(cards.map((card) => card.querySelector('h3')?.textContent?.trim())).toEqual([
      TRANSLATIONS.skills_tiers.professional.label,
      TRANSLATIONS.skills_tiers.portfolio.label,
      TRANSLATIONS.skills_tiers.not_claimed.label,
    ]);
    // Every tier keeps its own items: the middle card is the long one, the side cards are short.
    expect(cards.map((card) => card.querySelectorAll('li').length)).toEqual([2, 2, 1]);
  });

  it('keeps the corner-exclusion spacers empty and hidden from assistive technology', async () => {
    const host = await create();
    const spacers = Array.from(host.querySelectorAll('.skills-t__notch'));

    expect(spacers.length).toBe(2);
    for (const spacer of spacers) {
      expect(spacer.getAttribute('aria-hidden')).toBe('true');
      expect(spacer.textContent?.trim()).toBe('');
      // Nothing focusable can hide inside a decorative spacer.
      expect(spacer.querySelector('a, button, input, [tabindex]')).toBeNull();
    }
  });

  it('renders a plain stack — no frame, no notch custom properties — outside the lg breakpoint', async () => {
    // jsdom never matches `min-width: 1024px`, which is exactly the stacked layout: the same
    // state a real browser gets below 1024px.
    const host = await create();
    const card = host.querySelector<HTMLElement>('[data-testid="skills-card-portfolio"]');

    expect(host.querySelector('svg')).toBeNull();
    expect(card?.getAttribute('style')).toBeFalsy();
    expect(host.querySelector('.skills-t')?.classList.contains('skills-t--ready')).toBe(false);
  });
});
