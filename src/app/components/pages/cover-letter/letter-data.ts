import en from '../../../../assets/i18n/en.json';
import { CV_PROJECTS, FLAGSHIP_PROJECTS, type CvProject } from '../../../data/projects';

/**
 * Canonical English source for the cover-letter builder.
 *
 * The builder always writes English, whatever language the rest of the app is showing, so it reads
 * the English bundles directly instead of the translate service: `en.json` is imported statically
 * (compiled into the lazy chunk) and `projects.ts` is the same data module `/projects` renders.
 * That is what keeps a letter byte-identical to the CV it claims to summarise — no second copy of
 * the wording lives in this feature.
 */

export interface LetterContact {
  email: string;
  website: string;
  linkedin: string;
  github: string;
}

export interface LetterExperience {
  /** Stable id used by the job-description matcher. */
  id: string;
  company: string;
  role: string;
  period: string;
  location: string;
  highlights: string[];
  /** Technology / domain tags the matcher scores against. */
  tags: string[];
}

export interface LetterProject {
  id: string;
  name: string;
  stack: string;
  kind: string;
  summary: string;
  /** The verified measurement with its command, e.g. "623 automated test cases (vitest run)". */
  evidence: string | null;
  /** The same figure as a sentence fragment: "623 automated test cases". */
  evidenceProse: string | null;
  /** The stack as a comma list, ready to sit inside prose: "Vue 3, Pinia, TypeScript". */
  stackProse: string;
  /** Primary live/npm link, absolute. */
  url: string;
  links: { label: string; url: string }[];
  tags: string[];
}

export interface LetterAvailability {
  timezone: string;
  remote: string;
  notice: string;
}

const contact = en.about as unknown as { email: string; linkedin: string; github: string };

export const LETTER_NAME = en.about.name;
export const LETTER_ROLE = en.about.title;
export const LETTER_LOCATION = en.about.location;

export const LETTER_CONTACT: LetterContact = {
  email: contact.email,
  website: 'mmylana.my.id',
  linkedin: contact.linkedin,
  github: contact.github,
};

/**
 * The three engineering roles, in CV order. The fourth CV entry (PT Dyandra Promosindo) is a
 * non-engineering project-officer role and is deliberately not offered as a letter highlight.
 */
export const LETTER_EXPERIENCE: LetterExperience[] = en.experience.items
  .filter((item) => !item.role.toLowerCase().includes('non-engineering'))
  .map((item) => ({
    id: experienceId(item.company),
    company: item.company,
    role: item.role,
    period: item.period,
    location: item.location,
    highlights: [...item.desc],
    tags: experienceTags(item.role),
  }));

/**
 * `en.json` keys its project copy by id. Declared before `LETTER_PROJECTS` on purpose: that const
 * maps over the records at module-init time, and a `const` declared further down would still be in
 * its temporal dead zone when the map runs.
 */
type ProjectCopy = { summary: string; detail?: string; note?: string };
const PROJECT_COPY = en.projects.items as unknown as Record<string, ProjectCopy>;

export const LETTER_AVAILABILITY: LetterAvailability = {
  timezone: en.availability.timezone,
  remote: en.availability.remote,
  notice: en.availability.notice,
};

/** Craft / testing proof, quoted from the CV's own "Verifiable evidence" block. */
export const LETTER_CRAFT = {
  title: en.evidence.title,
  lines: [en.evidence.a11y_body, en.evidence.build_body, en.evidence.gates_note],
};

/** Every flagship (one application, one package, one CLI) plus every supporting live application. */
export const LETTER_PROJECTS: LetterProject[] = [...FLAGSHIP_PROJECTS, ...supportingLive()]
  .map(toLetterProject)
  .filter((project): project is LetterProject => project !== null);

function supportingLive(): CvProject[] {
  return CV_PROJECTS.filter(
    (project) => project.tier === 'supporting' && project.classification === 'verified',
  );
}

function toLetterProject(project: CvProject): LetterProject | null {
  const item = PROJECT_COPY[project.id];
  if (!item) return null;
  return {
    id: project.id,
    name: project.name,
    stack: project.stack,
    kind: project.kind,
    summary: item.summary,
    evidence: measurement(project),
    evidenceProse: measurementProse(project),
    stackProse: project.stack
      .split('·')
      .map((part) => part.trim())
      .filter(Boolean)
      .join(', '),
    url: project.primaryLink.url,
    links: [
      { label: project.primaryLink.label, url: project.primaryLink.url },
      ...project.secondaryLinks
        .filter((link) => link.kind !== 'playground')
        .map((link) => ({ label: link.label, url: link.url })),
    ],
    tags: projectTags(project),
  };
}

/**
 * The measurement as prose, without the command in brackets: a letter sentence cannot carry
 * nested parentheses. The full template with the command stays available as `evidence`.
 */
function measurementProse(project: CvProject): string | null {
  const evidence = project.evidence;
  if (!evidence) return null;
  const count = evidence.count.toLocaleString('en-US');
  const unit: string = evidence.unit;
  switch (unit) {
    case 'test_cases':
      return `${count} automated test cases`;
    case 'test_files':
      return `${count} test files`;
    case 'test_cases_suites':
      return `${count} test cases across ${evidence.suites ?? 0} suites`;
    case 'harness_assertions':
      return `${count} harness assertions`;
    default:
      return `${count} ${unit.replace(/_/g, ' ')}`;
  }
}

/** Renders the same measurement template `/projects` uses, so the figures never drift. */
function measurement(project: CvProject): string | null {
  const evidence = project.evidence;
  if (!evidence) return null;
  const templates = en.projects.measurement as unknown as Record<string, string | undefined>;
  const template = templates[evidence.unit];
  if (!template) return null;
  return template
    .replace('{{count}}', evidence.count.toLocaleString('en-US'))
    .replace('{{command}}', evidence.command)
    .replace('{{suites}}', String(evidence.suites ?? 0));
}

function experienceId(company: string): string {
  const value = company.toLowerCase();
  if (value.includes('cukai')) return 'bea-cukai';
  if (value.includes('mandiri')) return 'kopra';
  if (value.includes('lawencon')) return 'lawencon';
  return value.replace(/[^a-z0-9]+/g, '-');
}

function experienceTags(role: string): string[] {
  const value = role.toLowerCase();
  const tags: string[] = [];
  if (value.includes('react')) tags.push('react');
  if (value.includes('ant design')) tags.push('ant-design');
  if (value.includes('angular')) tags.push('angular');
  if (value.includes('tailwind')) tags.push('tailwind');
  if (value.includes('primeng')) tags.push('primeng');
  return tags;
}

/**
 * Tags come from the record itself (stack, kind, tier) rather than a parallel list, so adding a
 * project to `projects.ts` automatically makes it matchable here.
 */
function projectTags(project: CvProject): string[] {
  const stack = project.stack.toLowerCase();
  const tags = new Set<string>(['typescript']);
  if (stack.includes('angular')) tags.add('angular');
  if (stack.includes('react')) tags.add('react');
  if (stack.includes('vue')) tags.add('vue');
  if (stack.includes('svelte')) tags.add('svelte');
  if (stack.includes('tailwind')) tags.add('tailwind');
  if (stack.includes('ant design')) tags.add('ant-design');
  if (stack.includes('supabase')) tags.add('supabase');
  if (project.kind === 'package') tags.add('package');
  if (project.tier === 'flagship') tags.add('flagship');
  if (/crypto|commerce|financial/i.test(`${project.name} ${project.stack}`)) tags.add('fintech');
  return [...tags];
}

/** Contact lines in the order they appear on the CV: email, site, LinkedIn, GitHub. */
export function contactLines(extraPhone = ''): string[] {
  const lines = [
    LETTER_CONTACT.email,
    LETTER_CONTACT.website,
    LETTER_CONTACT.linkedin,
    LETTER_CONTACT.github,
  ];
  const phone = extraPhone.trim();
  return phone ? [lines[0], phone, ...lines.slice(1)] : lines;
}

/**
 * `Frontend Developer · React · Ant Design` becomes `Frontend Developer (React, Ant Design)` —
 * the `·` separators read like a resume line, not like a sentence.
 */
export function roleProse(role: string): string {
  const [title, ...tech] = role.split('·').map((part) => part.trim());
  return tech.length ? `${title} (${tech.join(', ')})` : title;
}

export function experienceById(id: string): LetterExperience | undefined {
  return LETTER_EXPERIENCE.find((entry) => entry.id === id);
}

export function projectById(id: string): LetterProject | undefined {
  return LETTER_PROJECTS.find((project) => project.id === id);
}
