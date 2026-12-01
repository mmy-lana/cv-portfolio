import { LETTER_BLOCKS, type LetterBlockId } from './letter-format';

/**
 * Draft persistence for the cover-letter builder.
 *
 * `localStorage` is untrusted input: it survives deploys, other tabs write it, and a user can paste
 * anything into it. `parseDraft` therefore validates every field against an explicit schema and
 * falls back to the default draft on anything unexpected, instead of letting a half-typed object
 * reach the templates.
 */

export const DRAFT_STORAGE_KEY = 'mmylana_cover_letter_draft_v1';

const DRAFT_VERSION = 1;
const MAX_TEXT = 20_000;
const BLOCK_IDS = LETTER_BLOCKS.map((block) => block.id);

export interface CoverLetterDraft {
  version: typeof DRAFT_VERSION;
  companyName: string;
  roleTitle: string;
  hiringManager: string;
  customHook: string;
  timezoneOverlap: string;
  phone: string;
  jobDescription: string;
  blocks: LetterBlockId[];
  experienceIds: string[];
  projectIds: string[];
}

export function createDefaultDraft(): CoverLetterDraft {
  return {
    version: DRAFT_VERSION,
    companyName: '',
    roleTitle: '',
    hiringManager: '',
    customHook: '',
    timezoneOverlap: '',
    phone: '',
    jobDescription: '',
    // A first letter lands inside the 150–250 word target: the evidence block is long, so it is
    // offered in "Available blocks" rather than switched on by default.
    blocks: ['experience', 'projects', 'availability'],
    experienceIds: [],
    projectIds: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.slice(0, MAX_TEXT) : fallback;
}

function idList(value: unknown, allowed?: string[]): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string' || !entry.trim()) continue;
    if (allowed && !allowed.includes(entry)) continue;
    if (seen.has(entry)) continue;
    seen.add(entry);
    out.push(entry);
  }
  return out;
}

/** Strict validation: unknown shape, wrong version or junk values all collapse to the default. */
export function isCoverLetterDraft(value: unknown): value is CoverLetterDraft {
  if (!isRecord(value)) return false;
  if (value['version'] !== DRAFT_VERSION) return false;
  for (const key of [
    'companyName',
    'roleTitle',
    'hiringManager',
    'customHook',
    'timezoneOverlap',
    'phone',
    'jobDescription',
  ]) {
    if (typeof value[key] !== 'string') return false;
  }
  if (!Array.isArray(value['blocks'])) return false;
  if (!Array.isArray(value['experienceIds'])) return false;
  if (!Array.isArray(value['projectIds'])) return false;
  return true;
}

/** Coerces a parsed value into a usable draft, dropping anything that fails validation. */
export function normalizeDraft(value: unknown): CoverLetterDraft {
  const defaults = createDefaultDraft();
  if (!isRecord(value) || value['version'] !== DRAFT_VERSION) return defaults;

  const blocks = idList(value['blocks'], BLOCK_IDS) as LetterBlockId[];
  return {
    version: DRAFT_VERSION,
    companyName: text(value['companyName']),
    roleTitle: text(value['roleTitle']),
    hiringManager: text(value['hiringManager']),
    customHook: text(value['customHook']),
    timezoneOverlap: text(value['timezoneOverlap']),
    phone: text(value['phone']),
    jobDescription: text(value['jobDescription']),
    // A draft with every block removed is legal, so only a missing array falls back.
    blocks: Array.isArray(value['blocks']) ? blocks : defaults.blocks,
    experienceIds: idList(value['experienceIds']),
    projectIds: idList(value['projectIds']),
  };
}

/** Parses a raw `localStorage` value; anything unparseable yields the default draft. */
export function parseDraft(raw: string | null | undefined): CoverLetterDraft {
  if (typeof raw !== 'string' || !raw.trim()) return createDefaultDraft();
  try {
    return normalizeDraft(JSON.parse(raw) as unknown);
  } catch {
    return createDefaultDraft();
  }
}

export function serializeDraft(draft: CoverLetterDraft): string {
  return JSON.stringify(normalizeDraft(draft));
}

/** Storage access is injectable so the unit tests can pass a fake. */
export function loadDraft(storage: Pick<Storage, 'getItem'> | null | undefined): CoverLetterDraft {
  if (!storage) return createDefaultDraft();
  try {
    return parseDraft(storage.getItem(DRAFT_STORAGE_KEY));
  } catch {
    return createDefaultDraft();
  }
}

export function saveDraft(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  draft: CoverLetterDraft,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(DRAFT_STORAGE_KEY, serializeDraft(draft));
    return true;
  } catch {
    // Private mode and full quotas both throw here; the builder keeps working in memory.
    return false;
  }
}

export function clearDraft(storage: Pick<Storage, 'removeItem'> | null | undefined): void {
  if (!storage) return;
  try {
    storage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Nothing to do: the in-memory draft is still reset by the caller.
  }
}
