import {
  LETTER_BLOCKS,
  buildLetterModel,
  countWords,
  defaultProjectIds,
  formatDate,
  letterBody,
  letterFileName,
  orderedExperienceIds,
  toMarkdown,
  toPlainText,
  type LetterInput,
} from './letter-format';
import { LETTER_CONTACT, LETTER_NAME, LETTER_PROJECTS } from './letter-data';
import { matchJobDescription } from './jd-matcher';

const today = new Date(2025, 11, 2);

function input(overrides: Partial<LetterInput> = {}): LetterInput {
  return {
    companyName: 'Contoh Teknologi',
    roleTitle: 'Senior Frontend Engineer',
    hiringManager: '',
    customHook: '',
    timezoneOverlap: '',
    phone: '',
    blocks: ['experience', 'projects', 'availability'],
    experienceIds: ['kopra'],
    projectIds: ['apograph'],
    today,
    ...overrides,
  };
}

const emptyMatch = matchJobDescription('');
const angularMatch = matchJobDescription('Angular, Tailwind CSS and banking products.');

describe('formatDate', () => {
  it('formats an unambiguous international date', () => {
    expect(formatDate(today)).toBe('2 December 2025');
    expect(formatDate(new Date(2024, 0, 31))).toBe('31 January 2024');
  });
});

describe('buildLetterModel', () => {
  it('addresses a hiring manager when one is given, and the team otherwise', () => {
    expect(buildLetterModel(input({ hiringManager: 'Rina' }), emptyMatch).greeting).toBe(
      'Dear Rina,',
    );
    expect(buildLetterModel(input(), emptyMatch).greeting).toBe('Dear Hiring Manager,');
  });

  it('builds a subject line from the role and company', () => {
    expect(buildLetterModel(input(), emptyMatch).subject).toBe(
      'Re: Senior Frontend Engineer at Contoh Teknologi',
    );
    expect(buildLetterModel(input({ roleTitle: '' }), emptyMatch).subject).toBe(
      'Re: Contoh Teknologi',
    );
    expect(buildLetterModel(input({ roleTitle: '', companyName: '' }), emptyMatch).subject).toBe(
      '',
    );
  });

  it('keeps the writer’s hook when there is one and the suggestion otherwise', () => {
    const suggested = buildLetterModel(input(), angularMatch);
    expect(suggested.hook).toBe(angularMatch.hook);

    const custom = buildLetterModel(input({ customHook: '  My own opening.  ' }), angularMatch);
    expect(custom.hook).toBe('My own opening.');
  });

  it('renders the blocks in the order the writer arranged them', () => {
    const model = buildLetterModel(
      input({ blocks: ['availability', 'experience', 'projects'] }),
      emptyMatch,
    );
    expect(model.blocks.map((block) => block.id)).toEqual([
      'availability',
      'experience',
      'projects',
    ]);
  });

  it('drops a block whose selection is empty instead of printing a heading alone', () => {
    const model = buildLetterModel(
      input({ blocks: ['experience', 'projects'], experienceIds: [], projectIds: [] }),
      emptyMatch,
    );
    expect(model.blocks).toEqual([]);
  });

  it('ignores block ids it does not know', () => {
    const model = buildLetterModel(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      input({ blocks: ['projects', 'nope' as any] }),
      emptyMatch,
    );
    expect(model.blocks.map((block) => block.id)).toEqual(['projects']);
  });

  it('omits the phone number by default (D-014) and includes it only when typed', () => {
    expect(buildLetterModel(input(), emptyMatch).contacts).not.toContain('+62');
    const withPhone = buildLetterModel(input({ phone: ' +62 812 0000 0000 ' }), emptyMatch);
    expect(withPhone.contacts[1]).toBe('+62 812 0000 0000');
    expect(withPhone.contacts[0]).toBe(LETTER_CONTACT.email);
  });

  it('renders availability as closing prose, not a bulleted CV section', () => {
    const model = buildLetterModel(input({ blocks: ['availability'] }), emptyMatch);
    const block = model.blocks[0];
    expect(block.lead).toBe('');
    expect(block.bullets).toEqual([]);
    expect(block.paragraphs.join(' ')).toContain('WIB (UTC+7)');
    expect(block.paragraphs.join(' ')).toContain('remote');
    expect(block.paragraphs.join(' ')).toContain('one month');
  });

  it('appends a manual timezone-overlap note when supplied', () => {
    const model = buildLetterModel(
      input({ blocks: ['availability'], timezoneOverlap: 'I can overlap 4 hours with CET.' }),
      emptyMatch,
    );
    expect(model.blocks[0].paragraphs[0]).toContain('I can overlap 4 hours with CET.');
  });

  it('quotes the CV evidence block verbatim in the craft block', () => {
    const model = buildLetterModel(input({ blocks: ['craft'] }), emptyMatch);
    expect(model.blocks[0].lead).toBe('On testing and accessibility:');
    expect(model.blocks[0].paragraphs.join(' ')).toContain('axe');
    expect(model.blocks[0].paragraphs.join(' ')).toContain('Prettier');
  });

  it('writes each project as one readable sentence with its evidence and absolute link', () => {
    const model = buildLetterModel(input({ blocks: ['projects'] }), emptyMatch);
    const line = model.blocks[0].bullets[0];

    expect(model.blocks[0].lead).toBe('Public work & verification:');
    expect(line).toContain('apograph-agents');
    expect(line).toContain('TypeScript, Node CLI, Playwright');
    expect(line).toContain('backed by 378 test cases across 23 suites');
    expect(line).toContain('(https://www.npmjs.com/package/apograph-agents).');
    // One em-dash separates the project from its description; nothing ends up "view., backed by".
    expect(line.match(/—/g) ?? []).toHaveLength(1);
    expect(line).not.toMatch(/\.,/);
    expect(line).not.toMatch(/\.[a-z]+\.[a-z]+.*\(https/);
  });

  it('writes experience as prose instead of a resume line', () => {
    const model = buildLetterModel(input({ blocks: ['experience'] }), emptyMatch);
    const line = model.blocks[0].bullets[0];

    expect(model.blocks[0].lead).toBe('Selected experience:');
    // The CV role line for Kopra names TypeScript too, and `roleProse` copies it verbatim.
    expect(line.startsWith('Software Engineer (Angular, TypeScript, Tailwind CSS) at ')).toBe(true);
    expect(line).toContain(': Built frontend modules');
    // The "·" separators of the CV role line are gone.
    expect(line.split(':')[0]).not.toContain('·');
  });
});

describe('word count', () => {
  it('counts the body only, not the header or signature', () => {
    const model = buildLetterModel(input(), angularMatch);
    const words = countWords(letterBody(model));
    expect(words).toBeGreaterThan(60);
    // The name, contacts and signature are not part of the measured body.
    expect(letterBody(model)).not.toContain(LETTER_NAME);
  });

  it('returns zero for empty text', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   \n  ')).toBe(0);
  });
});

describe('plain text output', () => {
  const model = buildLetterModel(input({ hiringManager: 'Rina' }), angularMatch);
  const text = toPlainText(model);

  it('starts with the header and ends with the signature', () => {
    expect(text.startsWith(LETTER_NAME)).toBe(true);
    expect(text.trimEnd().endsWith(LETTER_CONTACT.website)).toBe(true);
  });

  it('includes the date, greeting, hook and natural lead-ins', () => {
    expect(text).toContain('2 December 2025');
    expect(text).toContain('Dear Rina,');
    expect(text).toContain(model.hook);
    expect(text).toContain('Selected experience:');
    expect(text).toContain('Public work & verification:');
  });

  it('never prints all-caps resume headings', () => {
    expect(text).not.toMatch(/HIGHLIGHTS/);
    expect(text).not.toMatch(/AVAILABILITY & LOGISTICS/);
    expect(text).not.toMatch(/^(EXPERIENCE|PROJECTS|CRAFT)\b/m);
  });

  it('never contains a phone number unless one was typed', () => {
    expect(text).not.toMatch(/\+\d{2}[\s\d]{6,}/);
  });

  it('never emits triple blank lines', () => {
    expect(text).not.toMatch(/\n{3,}/);
  });
});

describe('markdown output', () => {
  const markdown = toMarkdown(buildLetterModel(input(), angularMatch));

  it('uses a title, bold lead-ins and bullet lists — no resume section headings', () => {
    expect(markdown).toContain(`# ${LETTER_NAME}`);
    expect(markdown).toContain('**Selected experience:**');
    expect(markdown).toMatch(/^- /m);
    expect(markdown).not.toContain('## ');
  });

  it('keeps the same content as the plain-text export', () => {
    const text = toPlainText(buildLetterModel(input(), angularMatch));
    expect(markdown).toContain('378 test cases across 23 suites');
    expect(text).toContain('378 test cases across 23 suites');
  });
});

describe('letterFileName', () => {
  it('names the file after the company and the writer', () => {
    expect(letterFileName(buildLetterModel(input(), emptyMatch), 'txt')).toBe(
      'Cover_Letter_Contoh_Teknologi_Muhammad_Maulana_Yusuf.txt',
    );
  });

  it('strips punctuation, collapses spaces and handles diacritics', () => {
    const model = buildLetterModel(
      input({ companyName: 'PT. Éxample  Teknologi, Tbk.' }),
      emptyMatch,
    );
    expect(letterFileName(model, 'md')).toBe(
      'Cover_Letter_PT_Example_Teknologi_Tbk_Muhammad_Maulana_Yusuf.md',
    );
  });

  it('falls back to "Company" when no company was typed', () => {
    expect(letterFileName(buildLetterModel(input({ companyName: '' }), emptyMatch), 'txt')).toBe(
      'Cover_Letter_Role_Muhammad_Maulana_Yusuf.txt',
    );
  });
});

describe('defaults', () => {
  it('defaults the projects to the flagship applications', () => {
    // One flagship is an application now (Social Scheduler); the other two are a package and a CLI,
    // which the default deliberately leaves out — a letter opens on live applications.
    const ids = defaultProjectIds();
    expect(ids).toEqual(['social-scheduler']);
    for (const id of ids) {
      const project = LETTER_PROJECTS.find((entry) => entry.id === id);
      expect(project?.tags).toContain('flagship');
      expect(project?.kind).toBe('application');
    }
  });

  it('leads with the best match, then impact order, and caps the selection at two', () => {
    // Angular: Kopra leads, and the second slot is the current role — never the two-month stint.
    expect(orderedExperienceIds(angularMatch)).toEqual(['kopra', 'bea-cukai']);
    // No description: impact/recency order on its own.
    expect(orderedExperienceIds(emptyMatch)).toEqual(['bea-cukai', 'kopra']);
    expect(orderedExperienceIds(emptyMatch, 3)).toEqual(['bea-cukai', 'kopra', 'lawencon']);
  });

  it('exposes the four block types the builder offers', () => {
    expect(LETTER_BLOCKS.map((block) => block.id)).toEqual([
      'experience',
      'projects',
      'craft',
      'availability',
    ]);
  });
});
