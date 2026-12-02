import {
  LETTER_AVAILABILITY,
  LETTER_CONTACT,
  LETTER_CRAFT,
  LETTER_EXPERIENCE,
  LETTER_LOCATION,
  LETTER_NAME,
  LETTER_PROJECTS,
  LETTER_ROLE,
  contactLines,
  experienceById,
  projectById,
  roleProse,
  type LetterProject,
} from './letter-data';
import type { JdMatch } from './jd-matcher';

/**
 * Turns the builder state into one letter model, then renders that model as plain text, markdown
 * and the on-screen preview. Everything downstream of `buildLetterModel` is a pure function of the
 * model, so the preview, the clipboard, the downloads and the print view can never disagree.
 */

export type LetterBlockId = 'experience' | 'projects' | 'craft' | 'availability';

export interface LetterBlockMeta {
  id: LetterBlockId;
  title: string;
  hint: string;
}

export const LETTER_BLOCKS: LetterBlockMeta[] = [
  {
    id: 'experience',
    title: 'Experience highlights',
    hint: 'The role or roles that best answer this description.',
  },
  {
    id: 'projects',
    title: 'Project highlights',
    hint: 'Verifiable projects with their live or npm links.',
  },
  {
    id: 'craft',
    title: 'Craft & testing proof',
    hint: "The CV's own evidence block: accessibility scans and quality gates.",
  },
  {
    id: 'availability',
    title: 'Availability & logistics',
    hint: 'Timezone, remote readiness and notice period.',
  },
];

export interface LetterBlock {
  id: LetterBlockId;
  /** Natural lead-in rendered as body copy. Empty means the block runs straight into the letter. */
  lead: string;
  paragraphs: string[];
  bullets: string[];
}

export interface LetterModel {
  name: string;
  role: string;
  location: string;
  contacts: string[];
  date: string;
  recipient: { company: string; role: string; hiringManager: string };
  subject: string;
  greeting: string;
  hook: string;
  blocks: LetterBlock[];
  closing: string;
  signatureName: string;
  signatureLinks: string[];
}

export interface LetterInput {
  companyName: string;
  roleTitle: string;
  hiringManager: string;
  /** Blank means "use the matcher's suggestion". */
  customHook: string;
  /** Extra logistics line, e.g. "I can overlap 4 hours with CET." */
  timezoneOverlap: string;
  /** Blank by default: D-014 keeps phone numbers off every public surface. */
  phone: string;
  blocks: LetterBlockId[];
  experienceIds: string[];
  projectIds: string[];
  /** Injectable for deterministic tests. */
  today?: Date;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** `2 December 2025` — unambiguous for an international reader. */
export function formatDate(date: Date): string {
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/** One readable sentence per project: no double em-dashes, no bare domains, no nested brackets. */
export function projectSentence(project: LetterProject): string {
  // The summaries are written as sentences, so their full stop is stripped before the evidence
  // clause is attached — otherwise every bullet reads "view., backed by".
  const summary = project.summary.trim().replace(/[.!?]+$/, '');
  const backed = project.evidenceProse ? `, backed by ${project.evidenceProse}` : '';
  const url = project.url.startsWith('http') ? project.url : `https://${project.url}`;
  return `${project.name} (${project.stackProse}) — ${summary}${backed} (${url}).`;
}

function buildBlock(id: LetterBlockId, input: LetterInput): LetterBlock | null {
  if (!LETTER_BLOCKS.some((block) => block.id === id)) return null;

  if (id === 'experience') {
    const chosen = input.experienceIds
      .map((experienceId) => experienceById(experienceId))
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
    if (!chosen.length) return null;
    return {
      id,
      lead: 'Selected experience:',
      paragraphs: [],
      bullets: chosen.map(
        (entry) =>
          `${roleProse(entry.role)} at ${entry.company} (${entry.period}): ${entry.highlights[0]}`,
      ),
    };
  }

  if (id === 'projects') {
    const chosen = input.projectIds
      .map((projectId) => projectById(projectId))
      .filter((project): project is LetterProject => Boolean(project));
    if (!chosen.length) return null;
    return {
      id,
      lead: 'Public work & verification:',
      paragraphs: [],
      bullets: chosen.map(projectSentence),
    };
  }

  if (id === 'craft') {
    return {
      id,
      lead: 'On testing and accessibility:',
      paragraphs: [LETTER_CRAFT.lines[0], LETTER_CRAFT.lines[1]],
      bullets: [],
    };
  }

  const overlap = input.timezoneOverlap.trim();
  return {
    id,
    // Logistics close the letter as prose, so the block gets no lead-in of its own.
    lead: '',
    paragraphs: [
      [LETTER_AVAILABILITY.timezone, overlap].filter(Boolean).join(' '),
      `${LETTER_AVAILABILITY.remote} ${LETTER_AVAILABILITY.notice}`,
    ],
    bullets: [],
  };
}

/** Assembles the whole letter. Blocks keep the order the writer dragged them into. */
export function buildLetterModel(input: LetterInput, match: JdMatch): LetterModel {
  const hook = input.customHook.trim() || match.hook;
  const blocks = input.blocks
    .map((id) => buildBlock(id, input))
    .filter((block): block is LetterBlock => block !== null);

  const company = input.companyName.trim();
  const role = input.roleTitle.trim();
  const manager = input.hiringManager.trim();

  return {
    name: LETTER_NAME,
    role: LETTER_ROLE,
    location: LETTER_LOCATION,
    contacts: contactLines(input.phone),
    date: formatDate(input.today ?? new Date()),
    recipient: { company, role, hiringManager: manager },
    subject: role
      ? `Re: ${role}${company ? ` at ${company}` : ''}`
      : company
        ? `Re: ${company}`
        : '',
    greeting: manager ? `Dear ${manager},` : 'Dear Hiring Manager,',
    hook,
    blocks,
    closing:
      'Thank you for reading. I would be glad to walk through the code, tests and trade-offs behind ' +
      'any of this work.',
    signatureName: LETTER_NAME,
    signatureLinks: [LETTER_CONTACT.email, LETTER_CONTACT.website],
  };
}

/** The body text only — what the word-count badge measures. */
export function letterBody(model: LetterModel): string {
  const parts = [model.hook];
  for (const block of model.blocks) {
    if (block.lead) parts.push(block.lead);
    parts.push(...block.paragraphs, ...block.bullets);
  }
  return parts.filter(Boolean).join(' ');
}

export function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

/** Plain text for an email body or a job-portal textarea. */
export function toPlainText(model: LetterModel): string {
  const lines: string[] = [];
  lines.push(model.name, model.role, model.contacts.join(' · '), '');
  lines.push(model.date, '');
  if (model.recipient.company) lines.push(model.recipient.company);
  if (model.recipient.role) lines.push(model.recipient.role);
  if (model.recipient.company || model.recipient.role) lines.push('');
  if (model.subject) lines.push(model.subject, '');
  lines.push(model.greeting, '', model.hook, '');

  for (const block of model.blocks) {
    if (block.lead) lines.push(block.lead, '');
    for (const paragraph of block.paragraphs) lines.push(paragraph, '');
    for (const bullet of block.bullets) lines.push(`• ${bullet}`);
    lines.push('');
  }

  lines.push(model.closing, '', 'Sincerely,', model.signatureName);
  if (model.signatureLinks.length) lines.push(model.signatureLinks.join(' · '));
  return (
    lines
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  );
}

/** Markdown for a GitHub gist, a notes app or a repo issue. */
export function toMarkdown(model: LetterModel): string {
  const lines: string[] = [];
  lines.push(`# ${model.name}`, '', `**${model.role}**`, '');
  lines.push(model.contacts.join(' · '), '');
  lines.push(`_${model.date}_`, '');
  if (model.recipient.company) lines.push(`**${model.recipient.company}**`);
  if (model.recipient.role) lines.push(`_${model.recipient.role}_`);
  if (model.recipient.company || model.recipient.role) lines.push('');
  if (model.subject) lines.push(`**${model.subject}**`, '');
  lines.push(model.greeting, '', model.hook, '');

  for (const block of model.blocks) {
    if (block.lead) lines.push(`**${block.lead}**`, '');
    for (const paragraph of block.paragraphs) lines.push(paragraph, '');
    for (const bullet of block.bullets) lines.push(`- ${bullet}`);
    lines.push('');
  }

  lines.push(model.closing, '', 'Sincerely,', `**${model.signatureName}**`);
  if (model.signatureLinks.length) lines.push('', model.signatureLinks.join(' · '));
  return (
    lines
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  );
}

/** `Cover_Letter_<Company>_<Name>.txt`, safe for every filesystem. */
export function letterFileName(model: LetterModel, extension: 'txt' | 'md'): string {
  const company = model.recipient.company || 'Role';
  const slug = (value: string): string =>
    value
      .normalize('NFKD')
      // Drop the combining accents NFKD just split off, so "É" becomes "E" and not "E_".
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Company';
  return `Cover_Letter_${slug(company)}_${slug(model.name)}.${extension}`;
}

/**
 * Default project picks for a letter with no job description yet: the flagship applications, at most
 * two. Without this the first visit shows a letter with no project evidence at all. The flagship
 * package and the flagship CLI are deliberately not defaulted — a letter's project block opens on
 * live applications, and the writer can switch to either of the other two from the picker.
 */
export function defaultProjectIds(): string[] {
  return LETTER_PROJECTS.filter(
    (project) => project.tags.includes('flagship') && project.kind === 'application',
  )
    .map((project) => project.id)
    .slice(0, 2);
}

/**
 * Experience ids in the order the letter should present them: the best match first, then the
 * remaining roles by impact and recency (Bea Cukai → Kopra → Lawencon). Without a match the impact
 * order stands on its own. Two roles by default — a letter is not a CV.
 */
export function orderedExperienceIds(match: JdMatch, limit = 2): string[] {
  const ranked = match.experience.filter((id) => experienceById(id));
  const fallback = LETTER_EXPERIENCE.map((entry) => entry.id);
  return (ranked.length ? ranked : fallback).slice(0, limit);
}

export { LETTER_EXPERIENCE, LETTER_PROJECTS };
