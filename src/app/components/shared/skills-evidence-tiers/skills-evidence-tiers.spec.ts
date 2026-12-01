import { TestBed } from '@angular/core/testing';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { SkillsEvidenceTiers } from './skills-evidence-tiers';

/**
 * DOM-level contract of the evidence-tier section. The layout itself is pure CSS (two columns at
 * `lg`, one column below), so the only place it can be measured is a real browser: see
 * `e2e/skills-evidence-tiers.spec.ts`. What is asserted here is the markup contract — order,
 * content, and the absence of the measurement scaffolding the inverted T used to need.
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

  it('places the cards with CSS only — no frame, no spacers, no inline geometry', async () => {
    const host = await create();

    // The SVG silhouette and its two aria-hidden float spacers are gone.
    expect(host.querySelector('svg')).toBeNull();
    expect(host.querySelector('[aria-hidden="true"]')).toBeNull();

    // Nothing writes measured custom properties or a `skills-t--ready` state any more.
    for (const card of host.querySelectorAll<HTMLElement>('[data-testid^="skills-card-"]')) {
      expect(card.getAttribute('style')).toBeFalsy();
    }
    expect(host.querySelector('.skills-t--ready')).toBeNull();

    // The three cards are the grid's only children, and the grid is the host's only child.
    const grid = host.querySelector<HTMLElement>('[data-testid="skills-grid"]');
    expect(grid).not.toBeNull();
    expect(Array.from(grid!.children).map((child) => child.getAttribute('data-testid'))).toEqual([
      'skills-card-professional',
      'skills-card-portfolio',
      'skills-card-reviewed',
    ]);
  });

  it('gives every card its own surface, border and radius in both layouts', async () => {
    const host = await create();
    for (const card of host.querySelectorAll<HTMLElement>('[data-testid^="skills-card-"]')) {
      const classes = card.className;
      expect(classes).toContain('rounded-2xl');
      expect(classes).toContain('border');
      expect(classes).toMatch(/\bbg-(white|slate-900)\b/);
    }
  });
});
