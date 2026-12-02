/**
 * Verified project shortlist presented by the CV site.
 *
 * Source of truth for every claim here: `portfolio-strengthening/SHORTLIST.md`
 * (Stage 1 gate results) and `portfolio-strengthening/VERIFICATION_LOG.md`
 * (executed commands). Classification is copied from that shortlist and is never
 * re-ranked here (DECISIONS.md D-056).
 *
 * Rules this file exists to enforce:
 * - an application, a package and a playground URL are three different things (D-055);
 * - a listed-only project never links as if it were a deployment;
 * - every URL below was probed during Stage 1, so no URL is invented.
 *
 * Shortlist revision (this file's current shape): the CV only carries work its author can
 * defend in an interview. `crypto-terminal` and `crm-workspace` are withheld, and
 * `apograph-agents` is promoted to the first flagship because the two blockers recorded in
 * `APOGRAPH_ASSESSMENT.md` §3 were cleared by the Stage 4 remediation: `robots.txt` is now
 * enforced before the first request (`src/crawler/robots.ts`) with its verdict written into the
 * evidence manifest, the unreproducible "75–85% baseline" claim is gone from the README, and the
 * suite is the reproducible evidence instead (378 tests across 23 suites, `node --test`).
 *
 * `tier`, `kind` and `classification` drive the computed counts on `/projects`;
 * nothing in this file is a marketing figure.
 */

export type CvProjectTier = 'flagship' | 'supporting' | 'listed';

export type CvProjectKind = 'application' | 'package' | 'cli';

export type CvProjectClassification = 'verified' | 'listed';

export interface CvProjectLink {
  url: string;
  label: string;
  /** `playground` marks a demo site that belongs to a package — a URL, never a record. */
  kind?: 'playground';
}

export interface CvProject {
  /** Stable id; also the suffix of the `projects.items.<id>.*` translation keys. */
  id: string;
  /** Display name, byte-identical to the catalog's entry where one exists. */
  name: string;
  tier: CvProjectTier;
  kind: CvProjectKind;
  classification: CvProjectClassification;
  /** Stack line — a technology list, never a quality claim. */
  stack: string;
  /** Primary public location: the live app, or the npm package for a package project. */
  primaryLink: CvProjectLink;
  /** Secondary links that are explicitly labelled as what they are. */
  secondaryLinks: CvProjectLink[];
  /** Reproducible test measurement, verbatim as recorded in Stage 1. */
  evidence?: {
    count: number;
    /** Translation key suffix under `projects.measurement.*`. */
    unit: 'test_cases' | 'test_files' | 'test_cases_suites' | 'harness_assertions';
    command: string;
    /** Suite count, only meaningful for the `test_cases_suites` unit. */
    suites?: number;
  };
  /** Present when the entry needs a provenance/scope disclosure (D-055, D-056). */
  disclosureKey?: string;
}

/**
 * Shortlist order is presentation order: `/`, `/projects` and the PDF all render this array in place
 * rather than re-sorting it. The cleanroom pipeline leads: it is the entry whose engineering (an
 * approval gate, a closed-loop compiler repair stage, three verification tiers, 378 tests) is the
 * most defensible thing on this CV. The Vue application and the React package follow as flagships,
 * then the six supporting live applications.
 */
export const CV_PROJECTS: CvProject[] = [
  {
    id: 'apograph',
    name: 'apograph-agents',
    tier: 'flagship',
    kind: 'cli',
    classification: 'verified',
    stack: 'TypeScript · Node CLI · Playwright',
    primaryLink: {
      url: 'https://www.npmjs.com/package/apograph-agents',
      label: 'npmjs.com/package/apograph-agents',
    },
    secondaryLinks: [],
    evidence: { count: 378, unit: 'test_cases_suites', command: 'node --test', suites: 23 },
  },
  {
    id: 'social-scheduler',
    name: 'Social Scheduler',
    tier: 'flagship',
    kind: 'application',
    classification: 'verified',
    stack: 'Vue 3 · Pinia · TypeScript · Dexie/IndexedDB',
    primaryLink: {
      url: 'https://vue-pinia-social-scheduler.vercel.app',
      label: 'vue-pinia-social-scheduler.vercel.app',
    },
    secondaryLinks: [],
    evidence: { count: 623, unit: 'test_cases', command: 'vitest run' },
  },
  {
    id: 'fetch-doctor',
    name: '@fetch-doctor/{core,react,shared}',
    tier: 'flagship',
    kind: 'package',
    classification: 'verified',
    stack: 'TypeScript · React 19',
    primaryLink: {
      url: 'https://www.npmjs.com/package/@fetch-doctor/core',
      label: 'npmjs.com/package/@fetch-doctor/core',
    },
    secondaryLinks: [
      {
        url: 'https://fetch-doctor-playground.vercel.app',
        label: 'fetch-doctor-playground.vercel.app',
        kind: 'playground',
      },
    ],
    evidence: { count: 16, unit: 'test_files', command: 'node --test' },
    disclosureKey: 'projects.items.fetch-doctor.note',
  },
  {
    id: 'help-desk',
    name: 'Help Desk',
    tier: 'supporting',
    kind: 'application',
    classification: 'verified',
    stack: 'Angular · Supabase',
    primaryLink: {
      url: 'https://angular-supabase-helpdesk-system.vercel.app',
      label: 'angular-supabase-helpdesk-system.vercel.app',
    },
    secondaryLinks: [],
    evidence: { count: 57, unit: 'test_cases', command: 'ng test' },
    disclosureKey: 'projects.items.help-desk.note',
  },
  {
    id: 'svelte-reads',
    name: 'SvelteReads',
    tier: 'supporting',
    kind: 'application',
    classification: 'verified',
    stack: 'SvelteKit 5 · Runes · TypeScript',
    primaryLink: {
      url: 'https://svelte-reads.vercel.app',
      label: 'svelte-reads.vercel.app',
    },
    secondaryLinks: [],
    evidence: { count: 321, unit: 'test_cases', command: 'vitest run' },
    disclosureKey: 'projects.items.svelte-reads.note',
  },
  {
    id: 'form-builder',
    name: 'Form Builder',
    tier: 'supporting',
    kind: 'application',
    classification: 'verified',
    stack: 'Drag-and-drop form studio · conditional logic',
    primaryLink: {
      url: 'https://drag-drop-form-builder-tan.vercel.app',
      label: 'drag-drop-form-builder-tan.vercel.app',
    },
    secondaryLinks: [],
    evidence: { count: 298, unit: 'test_cases', command: 'vitest run' },
  },
  {
    id: 'board-games',
    name: 'Board Games',
    tier: 'supporting',
    kind: 'application',
    classification: 'verified',
    stack: 'SvelteKit · Supabase Realtime · IndexedDB',
    primaryLink: {
      url: 'https://minimal-realtime-boardgames.vercel.app',
      label: 'minimal-realtime-boardgames.vercel.app',
    },
    secondaryLinks: [],
    evidence: { count: 386, unit: 'test_cases', command: 'vitest run' },
    disclosureKey: 'projects.items.board-games.note',
  },
  {
    id: 'habit-grid',
    name: 'Habit Grid',
    tier: 'supporting',
    kind: 'application',
    classification: 'verified',
    stack: 'Vue 3 · TypeScript · Vite',
    primaryLink: {
      url: 'https://30day-habit-grid.vercel.app',
      label: '30day-habit-grid.vercel.app',
    },
    secondaryLinks: [],
    evidence: { count: 94, unit: 'test_cases', command: 'vitest run' },
  },
  {
    id: 'commerce-admin',
    name: 'Commerce Admin',
    tier: 'supporting',
    kind: 'application',
    classification: 'verified',
    stack: 'React · Ant Design · Dexie (offline-first)',
    primaryLink: {
      url: 'https://react-antd-ecommerce-admin.vercel.app',
      label: 'react-antd-ecommerce-admin.vercel.app',
    },
    secondaryLinks: [],
    evidence: { count: 4295, unit: 'harness_assertions', command: 'verify:*' },
    disclosureKey: 'projects.items.commerce-admin.note',
  },
];

/** Flagship entries: one live application, one published package and one published CLI. */
export const FLAGSHIP_PROJECTS: CvProject[] = CV_PROJECTS.filter(
  (project) => project.tier === 'flagship',
);

/** Supporting live applications shown on `/projects` and linked from the CV. */
export const SUPPORTING_PROJECTS: CvProject[] = CV_PROJECTS.filter(
  (project) => project.tier === 'supporting',
);

/**
 * Listed-only entries: published, but with no deployment to point at.
 *
 * Empty after the shortlist revision — `apograph-agents` was the only listed entry and it is now a
 * flagship — and kept deliberately: the tier is the vocabulary that stops a package being counted
 * as a deployed application, so the compact CV asks this count whether it has anything to add to its
 * rolled-up line instead of hard-coding "and none".
 */
export const LISTED_PROJECTS: CvProject[] = CV_PROJECTS.filter(
  (project) => project.tier === 'listed',
);

/**
 * Per-category counts, derived — never hand-maintained (D-055).
 * A playground URL is counted as a playground, never as an application.
 */
export const PROJECT_COUNTS = {
  // Records (things). Never add the URL counts below to these.
  shortlistRecords: CV_PROJECTS.length,
  verifiedShortlistRecords: CV_PROJECTS.filter((project) => project.classification === 'verified')
    .length,
  flagships: FLAGSHIP_PROJECTS.length,
  flagshipApplications: FLAGSHIP_PROJECTS.filter((project) => project.kind === 'application')
    .length,
  verifiedPackageSets: FLAGSHIP_PROJECTS.filter((project) => project.kind === 'package').length,
  flagshipClis: FLAGSHIP_PROJECTS.filter((project) => project.kind === 'cli').length,
  supportingApplications: SUPPORTING_PROJECTS.filter((project) => project.kind === 'application')
    .length,
  listedOnlyEntries: LISTED_PROJECTS.length,
  verifiedLiveApplications: CV_PROJECTS.filter(
    (project) => project.kind === 'application' && project.classification === 'verified',
  ).length,
  // URLs (addresses). A playground URL belongs to Fetch Doctor and is not a record.
  playgroundUrls: CV_PROJECTS.reduce(
    (total, project) =>
      total + project.secondaryLinks.filter((link) => link.kind === 'playground').length,
    0,
  ),
} as const;
