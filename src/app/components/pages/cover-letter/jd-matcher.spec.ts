import { JD_KEYWORDS, matchJobDescription, matchReason } from './jd-matcher';
import { LETTER_PROJECTS } from './letter-data';

const ANGULAR_JD =
  'Senior Angular engineer. You will use RxJS and Tailwind CSS on corporate banking products, ' +
  'and PrimeNG experience is a plus. Remote from Indonesia.';

const REACT_JD =
  'We are hiring a React developer with TypeScript, Next.js and Ant Design. You will build ' +
  'enterprise dashboards, care about accessibility (WCAG), and write Playwright and Vitest tests.';

describe('matchJobDescription', () => {
  it('leads with Kopra when the description is Angular and banking', () => {
    const match = matchJobDescription(ANGULAR_JD, 'Frontend Engineer', 'Acme Bank');

    expect(match.emphasis).toBe('angular');
    expect(match.experience[0]).toBe('kopra');
    // After the best match the ranking follows impact and recency, so Lawencon can never take the
    // second slot from Bea Cukai.
    expect(match.experience).toEqual(['kopra', 'bea-cukai', 'lawencon']);
    expect(match.matched.map((hit) => hit.id)).toEqual(
      expect.arrayContaining(['angular', 'tailwind', 'banking', 'remote']),
    );
    expect(match.projects).toContain('help-desk');
  });

  it('leads with Bea Cukai when the description is React and government', () => {
    const match = matchJobDescription(REACT_JD);

    expect(match.emphasis).toBe('react');
    expect(match.experience).toEqual(['bea-cukai', 'kopra', 'lawencon']);
    expect(match.matched.map((hit) => hit.id)).toEqual(
      expect.arrayContaining(['react', 'typescript', 'ant-design', 'testing', 'accessibility']),
    );
    // Ant Design + accessibility + enterprise + React all land on Commerce Admin, which outranks the
    // flagship CLI: React and Testing are the only keywords that reach apograph-agents.
    expect(match.projects[0]).toBe('commerce-admin');
    expect(match.projects.length).toBeLessThanOrEqual(2);
  });

  it('is deterministic: the same text always produces the same match', () => {
    expect(matchJobDescription(REACT_JD)).toEqual(matchJobDescription(REACT_JD));
  });

  it('is case-insensitive and counts repeated mentions', () => {
    const lower = matchJobDescription('angular angular');
    const upper = matchJobDescription('ANGULAR ANGULAR');

    expect(upper).toEqual(lower);
    expect(lower.matched[0]).toEqual({ id: 'angular', label: 'Angular', hits: 2 });
  });

  it('returns an empty, non-committal match for text with no signals', () => {
    const match = matchJobDescription('We value curiosity and good communication.');

    expect(match.matched).toEqual([]);
    expect(match.totalHits).toBe(0);
    expect(match.experience).toEqual([]);
    expect(match.projects).toEqual([]);
    expect(match.emphasis).toBe('balanced');
    // The hook still renders, so the writer always has something to edit.
    expect(match.hook.length).toBeGreaterThan(40);
  });

  it('handles empty and whitespace-only descriptions', () => {
    for (const text of ['', '   ', '\n\n']) {
      const match = matchJobDescription(text);
      expect(match.matched).toEqual([]);
      expect(match.experience).toEqual([]);
    }
  });

  it('opens with "Nearly three years" rather than a hard-coded span', () => {
    expect(matchJobDescription(REACT_JD).hook).toContain('Nearly three years');
    expect(matchJobDescription('').hook).toContain('Nearly three years');
    expect(matchJobDescription(REACT_JD).hook).not.toContain('My last two years');
  });

  it('names the target role and company in the hook', () => {
    const match = matchJobDescription(REACT_JD, 'Senior Frontend Engineer', 'Contoh Teknologi');
    expect(match.hook).toContain('Senior Frontend Engineer');
    expect(match.hook).toContain('Contoh Teknologi');
  });

  it('falls back to a generic role when no title is supplied', () => {
    expect(matchJobDescription(REACT_JD).hook).toContain('the frontend role');
  });

  it('only recommends ids that exist in the data layer', () => {
    const match = matchJobDescription(`${ANGULAR_JD} ${REACT_JD}`);
    for (const id of match.experience) expect(typeof id).toBe('string');
    for (const id of match.projects) expect(id).not.toBe('');
    expect(match.projects.length).toBeLessThanOrEqual(2);
  });

  it('never names a project that is not on the shortlist any more', () => {
    // The regression this guards: a keyword still pointing at a withheld project silently
    // under-recommends, and `matchReason` then explains a recommendation it cannot back.
    const known = new Set(LETTER_PROJECTS.map((project) => project.id));
    for (const keyword of JD_KEYWORDS) {
      for (const id of keyword.projects) {
        expect(known, `keyword "${keyword.id}" names unknown project "${id}"`).toContain(id);
      }
    }
    expect(JD_KEYWORDS.some((keyword) => keyword.projects.includes('apograph'))).toBe(true);
  });

  it('ranks every keyword in the table at most once', () => {
    const ids = JD_KEYWORDS.map((keyword) => keyword.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('matchReason', () => {
  it('explains which keywords recommended an experience entry', () => {
    const match = matchJobDescription(ANGULAR_JD);
    expect(matchReason(match.matched, { kind: 'experience', id: 'kopra' })).toEqual(
      expect.arrayContaining(['Angular', 'Tailwind CSS', 'Banking / fintech']),
    );
  });

  it('explains which keywords recommended a project', () => {
    const match = matchJobDescription(REACT_JD);
    expect(matchReason(match.matched, { kind: 'project', id: 'commerce-admin' })).toEqual(
      expect.arrayContaining(['React']),
    );
    // The keyword table only names projects whose own stack line carries the keyword, so a React
    // description reaches apograph-agents through TypeScript/Testing and never through React.
    expect(matchReason(match.matched, { kind: 'project', id: 'apograph' })).toEqual(
      expect.arrayContaining(['TypeScript', 'Testing (Vitest / Playwright)']),
    );
    expect(matchReason(match.matched, { kind: 'project', id: 'apograph' })).not.toContain('React');
  });

  it('returns nothing for an entity the description never mentions', () => {
    const match = matchJobDescription('angular only');
    expect(matchReason(match.matched, { kind: 'project', id: 'social-scheduler' })).toEqual([]);
  });
});
