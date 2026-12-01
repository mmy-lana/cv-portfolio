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
 * rather than re-sorting it. The React + TypeScript flagship leads so the first project a reader
 * meets under the headline (`Frontend Developer — Angular · React · TypeScript`) is built from that
 * stack; the Vue flagship, the package, the supporting applications and the listed-only entry follow.
 */
export const CV_PROJECTS: CvProject[] = [
  {
    id: 'crypto-terminal',
    name: 'Crypto Terminal',
    tier: 'flagship',
    kind: 'application',
    classification: 'verified',
    stack: 'React · TypeScript · Vite',
    primaryLink: {
      url: 'https://crypto-terminal-analyzer.vercel.app',
      label: 'crypto-terminal-analyzer.vercel.app',
    },
    secondaryLinks: [],
    evidence: { count: 311, unit: 'test_cases', command: 'vitest run' },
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
    id: 'crm-workspace',
    name: 'CRM Workspace',
    tier: 'supporting',
    kind: 'application',
    classification: 'verified',
    stack: 'Angular · NG-ZORRO · Tailwind CSS',
    primaryLink: {
      url: 'https://angular-ngzorro-crm-workspace.vercel.app',
      label: 'angular-ngzorro-crm-workspace.vercel.app',
    },
    secondaryLinks: [],
    evidence: { count: 34, unit: 'test_cases', command: 'ng test' },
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
  {
    id: 'apograph',
    name: 'apograph-agents',
    tier: 'listed',
    kind: 'cli',
    classification: 'listed',
    stack: 'TypeScript CLI · three npm command names, two entry files',
    primaryLink: {
      url: 'https://www.npmjs.com/package/apograph-agents',
      label: 'npmjs.com/package/apograph-agents',
    },
    secondaryLinks: [],
    evidence: { count: 351, unit: 'test_cases_suites', command: 'node --test', suites: 23 },
    disclosureKey: 'projects.items.apograph.note',
  },
];

/** Flagship entries: the two applications plus the package. */
export const FLAGSHIP_PROJECTS: CvProject[] = CV_PROJECTS.filter(
  (project) => project.tier === 'flagship',
);

/** Supporting live applications shown on `/projects` and linked from the CV. */
export const SUPPORTING_PROJECTS: CvProject[] = CV_PROJECTS.filter(
  (project) => project.tier === 'supporting',
);

/** Listed-only entries: published, but with no deployment to point at. */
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
  supportingApplications: SUPPORTING_PROJECTS.filter((project) => project.kind === 'application')
    .length,
  listedOnlyPackages: LISTED_PROJECTS.length,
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
