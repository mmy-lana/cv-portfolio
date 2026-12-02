import { LETTER_EXPERIENCE, LETTER_PROJECTS, type LetterProject } from './letter-data';

/**
 * Deterministic job-description matcher.
 *
 * No model, no network, no randomness: a fixed keyword table is scanned over the text and each hit
 * scores the experience entries and projects that carry the same tag. The same text always
 * produces the same recommendation, which is what makes the behaviour unit-testable and what lets
 * a letter be reproduced later.
 */

export interface JdKeyword {
  id: string;
  /** How the match is shown in the builder. */
  label: string;
  /** Case-insensitive patterns; a hit is any one of them. */
  patterns: RegExp[];
  /** Experience ids this keyword strengthens. */
  experience: string[];
  /** Project ids this keyword strengthens. */
  projects: string[];
}

export interface JdMatch {
  /** Keywords found in the text, in table order. */
  matched: { id: string; label: string; hits: number }[];
  /** Total keyword hits, used to decide whether a description was supplied at all. */
  totalHits: number;
  /** Experience ids ordered best-first; empty when nothing matched. */
  experience: string[];
  /** Project ids ordered best-first (at most two). */
  projects: string[];
  /** Which story the letter should lead with. */
  emphasis: 'angular' | 'react' | 'balanced';
  /** Suggested opening paragraph; the builder lets the writer edit it. */
  hook: string;
}

/**
 * The fixed vocabulary. Every entry maps onto tags the data layer already attaches, and every
 * `projects` id names a record in `data/projects.ts` — a keyword pointing at a project that is no
 * longer on the shortlist would make `matchReason` claim a link that does not exist.
 *
 * The mappings stay literal: a keyword lists a project only where that project's own stack line
 * carries it. `apograph` is TypeScript + a Node CLI + Playwright, so it appears under `typescript`
 * and `testing` and nowhere else; `tailwind` has no flagship left that names Tailwind in its stack,
 * so it strengthens the experience entries only.
 */
export const JD_KEYWORDS: JdKeyword[] = [
  {
    id: 'angular',
    label: 'Angular',
    patterns: [/\bangular\b/i, /\brxjs\b/i, /\bng-?zorro\b/i, /\bprimeng\b/i],
    experience: ['kopra', 'lawencon'],
    projects: ['help-desk'],
  },
  {
    id: 'react',
    label: 'React',
    patterns: [/\breact(\.?js)?\b/i, /\bnext\.?js\b/i, /\bhooks?\b/i],
    experience: ['bea-cukai'],
    projects: ['commerce-admin', 'fetch-doctor'],
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    patterns: [/\btypescript\b/i, /\bts\b/i, /\btype[- ]safe(ty)?\b/i],
    experience: ['bea-cukai', 'kopra', 'lawencon'],
    projects: ['fetch-doctor', 'svelte-reads', 'social-scheduler', 'apograph'],
  },
  {
    id: 'tailwind',
    label: 'Tailwind CSS',
    patterns: [/\btailwind\b/i, /\butility[- ]first\b/i],
    experience: ['kopra'],
    projects: [],
  },
  {
    id: 'ant-design',
    label: 'Ant Design',
    patterns: [/\bant[- ]?design\b/i, /\bantd\b/i],
    experience: ['bea-cukai'],
    projects: ['commerce-admin'],
  },
  {
    id: 'testing',
    label: 'Testing (Vitest / Playwright)',
    patterns: [/\bplaywright\b/i, /\bvitest\b/i, /\bjest\b/i, /\bcypress\b/i, /\btest(ing|s)?\b/i],
    experience: [],
    projects: ['social-scheduler', 'board-games', 'form-builder', 'apograph'],
  },
  {
    id: 'accessibility',
    label: 'Accessibility / WCAG',
    patterns: [/\baccessibility\b/i, /\ba11y\b/i, /\bwcag\b/i, /\baxe\b/i, /\bscreen[- ]reader\b/i],
    experience: [],
    projects: ['commerce-admin'],
  },
  {
    id: 'webgl',
    label: 'WebGL / GSAP',
    patterns: [/\bwebgl\b/i, /\bgsap\b/i, /\bshaders?\b/i, /\bcanvas\b/i, /\banimation\b/i],
    experience: [],
    // No shortlist project does canvas or WebGL work, so this keyword can only inform the chip
    // list and the hook's skills line — it never claims a project backs it.
    projects: [],
  },
  {
    id: 'banking',
    label: 'Banking / fintech',
    patterns: [/\bbank(ing)?\b/i, /\bfintech\b/i, /\bpayment\b/i, /\bledger\b/i, /\bcredit\b/i],
    experience: ['kopra'],
    projects: ['commerce-admin'],
  },
  {
    id: 'enterprise',
    label: 'Enterprise / government',
    patterns: [
      /\benterprise\b/i,
      /\bgovernment\b/i,
      /\bpublic sector\b/i,
      /\bcustoms?\b/i,
      /\bregulator(y|ion)\b/i,
    ],
    experience: ['bea-cukai', 'kopra'],
    projects: ['help-desk', 'commerce-admin'],
  },
  {
    id: 'remote',
    label: 'Remote',
    patterns: [/\bremote(ly)?\b/i, /\bdistributed team\b/i, /\bwork from home\b/i, /\bwfh\b/i],
    experience: [],
    projects: [],
  },
  {
    id: 'design-system',
    label: 'Design systems',
    patterns: [/\bdesign system\b/i, /\bcomponent library\b/i, /\bstorybook\b/i],
    experience: ['kopra'],
    projects: ['commerce-admin'],
  },
];

/** Counts non-overlapping matches of one pattern. */
function countHits(text: string, pattern: RegExp): number {
  const global = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : 'gi');
  return (text.match(global) ?? []).length;
}

function scoreEntities(matched: JdMatch['matched']): {
  experience: Map<string, number>;
  projects: Map<string, number>;
} {
  const experience = new Map<string, number>();
  const projects = new Map<string, number>();
  for (const hit of matched) {
    const keyword = JD_KEYWORDS.find((entry) => entry.id === hit.id);
    if (!keyword) continue;
    // Diminishing weight: the first mention matters most, but repetition still counts.
    const weight = 1 + Math.min(hit.hits, 4);
    for (const id of keyword.experience) {
      experience.set(id, (experience.get(id) ?? 0) + weight);
    }
    for (const id of keyword.projects) {
      projects.set(id, (projects.get(id) ?? 0) + weight);
    }
  }
  return { experience, projects };
}

/**
 * Experience ranking.
 *
 * The single best-scoring role leads, because that is what the description is about. The rest
 * follow by impact and recency — the canonical CV order (Bea Cukai, Kopra, Lawencon) — instead of
 * by score, so a two-month Angular stint can never outrank the ten-month banking engagement or the
 * current role. That is the rule the writer asked for: Kopra *and* Bea Cukai, never Lawencon in
 * their place.
 */
function rankExperience(ids: string[], scores: Map<string, number>): string[] {
  const scored = ids.filter((id) => (scores.get(id) ?? 0) > 0);
  if (!scored.length) return [];
  const best = [...scored].sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0))[0];
  return [best, ...ids.filter((id) => id !== best)];
}

/** Projects keep pure score order, flagship first as the tie-break. */
function rankProjects(ids: string[], scores: Map<string, number>): string[] {
  return [...ids]
    .map((id, index) => ({ id, index, score: scores.get(id) ?? 0 }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .filter((entry) => entry.score > 0)
    .map((entry) => entry.id);
}

function projectRanking(scores: Map<string, number>): string[] {
  const flagshipFirst = [...LETTER_PROJECTS].sort((a, b) => {
    const aFlagship = a.tags.includes('flagship') ? 1 : 0;
    const bFlagship = b.tags.includes('flagship') ? 1 : 0;
    return bFlagship - aFlagship;
  });
  return rankProjects(
    flagshipFirst.map((project) => project.id),
    scores,
  ).slice(0, 2);
}

function emphasisOf(matched: JdMatch['matched']): JdMatch['emphasis'] {
  const hits = (id: string): number => matched.find((hit) => hit.id === id)?.hits ?? 0;
  const angular = hits('angular');
  const react = hits('react');
  if (angular === react) return 'balanced';
  return angular > react ? 'angular' : 'react';
}

/**
 * Builds the opening paragraph from the match. It only states facts the CV already states: the
 * matched technologies, the two enterprise engagements, and the verifiable projects.
 */
export function buildHook(
  match: Pick<JdMatch, 'matched' | 'emphasis' | 'experience' | 'projects'>,
  roleTitle: string,
  companyName: string,
): string {
  const role = roleTitle.trim() || 'the frontend role';
  const company = companyName.trim();
  const skills = match.matched
    .filter((hit) => hit.id !== 'remote')
    .slice(0, 3)
    .map((hit) => hit.label);
  const lead =
    match.emphasis === 'react'
      ? 'React'
      : match.emphasis === 'angular'
        ? 'Angular'
        : 'Angular and React';

  const skillsLine = skills.length
    ? ` Your description leans on ${skills.join(', ')}, where most of my recent work sits.`
    : '';

  return (
    `I am applying for ${role}${company ? ` at ${company}` : ''}. ` +
    // Feb 2024 → today is "nearly three years" and stays true for years; a hard number would rot.
    `Nearly three years of my work have gone into ${lead} on enterprise products — corporate ` +
    `banking at Kopra by Bank Mandiri and customs platforms at Bea Cukai.` +
    `${skillsLine} I bring typed code, automated accessibility checks and test suites that run in CI.`
  );
}

/** Scans a job description. Empty or unmatched text yields an empty, non-committal match. */
export function matchJobDescription(text: string, roleTitle = '', companyName = ''): JdMatch {
  const source = text ?? '';
  const matched: JdMatch['matched'] = [];
  for (const keyword of JD_KEYWORDS) {
    const hits = keyword.patterns.reduce((total, pattern) => total + countHits(source, pattern), 0);
    if (hits > 0) matched.push({ id: keyword.id, label: keyword.label, hits });
  }

  const totalHits = matched.reduce((total, hit) => total + hit.hits, 0);
  const { experience: experienceScores, projects: projectScores } = scoreEntities(matched);
  const experience = rankExperience(
    LETTER_EXPERIENCE.map((entry) => entry.id),
    experienceScores,
  );
  const projects = projectRanking(projectScores);
  const emphasis = emphasisOf(matched);
  const partial = { matched, emphasis, experience, projects };

  return {
    ...partial,
    totalHits,
    hook: buildHook(partial, roleTitle, companyName),
  };
}

/** Plain-language reason a card was recommended, for the builder's match list. */
export function matchReason(
  matched: JdMatch['matched'],
  target: { kind: 'experience'; id: string } | { kind: 'project'; id: string },
): string[] {
  return matched
    .filter((hit) => {
      const keyword = JD_KEYWORDS.find((entry) => entry.id === hit.id);
      if (!keyword) return false;
      return target.kind === 'experience'
        ? keyword.experience.includes(target.id)
        : keyword.projects.includes(target.id);
    })
    .map((hit) => hit.label);
}
