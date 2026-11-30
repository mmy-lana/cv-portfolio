import {
  DRAFT_STORAGE_KEY,
  clearDraft,
  createDefaultDraft,
  isCoverLetterDraft,
  loadDraft,
  normalizeDraft,
  parseDraft,
  saveDraft,
  serializeDraft,
} from './draft-store';

/** Minimal in-memory Storage stand-in, with hooks for the failure modes. */
function fakeStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  } as Storage;
}

describe('createDefaultDraft', () => {
  it('starts empty, with the blocks that fit the word target', () => {
    const draft = createDefaultDraft();
    expect(draft.version).toBe(1);
    expect(draft.companyName).toBe('');
    expect(draft.phone).toBe('');
    expect(draft.blocks).toEqual(['experience', 'projects', 'availability']);
    expect(draft.experienceIds).toEqual([]);
    expect(draft.projectIds).toEqual([]);
  });
});

describe('isCoverLetterDraft', () => {
  it('accepts a normalized draft', () => {
    expect(isCoverLetterDraft(createDefaultDraft())).toBe(true);
  });

  it('rejects non-objects, wrong versions and wrong field types', () => {
    expect(isCoverLetterDraft(null)).toBe(false);
    expect(isCoverLetterDraft('draft')).toBe(false);
    expect(isCoverLetterDraft([])).toBe(false);
    expect(isCoverLetterDraft({ ...createDefaultDraft(), version: 2 })).toBe(false);
    expect(isCoverLetterDraft({ ...createDefaultDraft(), companyName: 42 })).toBe(false);
    expect(isCoverLetterDraft({ ...createDefaultDraft(), blocks: 'experience' })).toBe(false);
  });
});

describe('normalizeDraft', () => {
  it('coerces junk values instead of trusting them', () => {
    const draft = normalizeDraft({
      version: 1,
      companyName: '  Acme  ',
      roleTitle: 7,
      hiringManager: null,
      customHook: undefined,
      timezoneOverlap: {},
      phone: ' +62 812 ',
      jobDescription: 'x'.repeat(50_000),
      blocks: ['projects', 'projects', 'unknown', 3, 'availability'],
      experienceIds: ['kopra', 'kopra', 12],
      projectIds: [],
    });

    expect(draft.companyName).toBe('  Acme  ');
    expect(draft.roleTitle).toBe('');
    expect(draft.hiringManager).toBe('');
    expect(draft.customHook).toBe('');
    expect(draft.timezoneOverlap).toBe('');
    expect(draft.phone).toBe(' +62 812 ');
    expect(draft.jobDescription.length).toBeLessThanOrEqual(20_000);
    expect(draft.blocks).toEqual(['projects', 'availability']);
    expect(draft.experienceIds).toEqual(['kopra']);
  });

  it('keeps a draft whose blocks were all removed', () => {
    expect(normalizeDraft({ ...createDefaultDraft(), blocks: [] }).blocks).toEqual([]);
  });

  it('falls back to the default draft for an unknown version', () => {
    expect(normalizeDraft({ ...createDefaultDraft(), version: 99 })).toEqual(createDefaultDraft());
  });
});

describe('parseDraft', () => {
  it('returns the default draft for missing or unparseable values', () => {
    expect(parseDraft(null)).toEqual(createDefaultDraft());
    expect(parseDraft(undefined)).toEqual(createDefaultDraft());
    expect(parseDraft('')).toEqual(createDefaultDraft());
    expect(parseDraft('   ')).toEqual(createDefaultDraft());
    expect(parseDraft('{not json')).toEqual(createDefaultDraft());
    expect(parseDraft('"a string"')).toEqual(createDefaultDraft());
    expect(parseDraft('null')).toEqual(createDefaultDraft());
  });

  it('round-trips a serialized draft', () => {
    const draft = { ...createDefaultDraft(), companyName: 'Acme', blocks: ['projects'] as const };
    const parsed = parseDraft(serializeDraft({ ...draft, blocks: [...draft.blocks] }));
    expect(parsed.companyName).toBe('Acme');
    expect(parsed.blocks).toEqual(['projects']);
  });
});

describe('loadDraft / saveDraft / clearDraft', () => {
  it('writes under the documented key and reads it back', () => {
    const storage = fakeStorage();
    expect(saveDraft(storage, { ...createDefaultDraft(), roleTitle: 'Frontend Engineer' })).toBe(
      true,
    );
    expect(storage.getItem(DRAFT_STORAGE_KEY)).toContain('Frontend Engineer');
    expect(loadDraft(storage).roleTitle).toBe('Frontend Engineer');
  });

  it('falls back to the default when the stored value is corrupt', () => {
    const storage = fakeStorage({ [DRAFT_STORAGE_KEY]: '{{{ broken' });
    expect(loadDraft(storage)).toEqual(createDefaultDraft());
  });

  it('survives a storage that throws on read or write', () => {
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    } as unknown as Storage;

    expect(loadDraft(throwing)).toEqual(createDefaultDraft());
    expect(saveDraft(throwing, createDefaultDraft())).toBe(false);
    expect(() => clearDraft(throwing)).not.toThrow();
  });

  it('treats a missing storage as "not persisted" rather than crashing', () => {
    expect(loadDraft(null)).toEqual(createDefaultDraft());
    expect(saveDraft(undefined, createDefaultDraft())).toBe(false);
    expect(() => clearDraft(null)).not.toThrow();
  });

  it('clears the draft', () => {
    const storage = fakeStorage();
    saveDraft(storage, createDefaultDraft());
    clearDraft(storage);
    expect(storage.getItem(DRAFT_STORAGE_KEY)).toBeNull();
  });
});
