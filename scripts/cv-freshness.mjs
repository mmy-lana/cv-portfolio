// Freshness contract for the shipped CV PDF.
//
//   npm run cv:check     verify src/assets/cv/*.pdf was built from the current sources
//   (imported by)        e2e/cv-pdf.spec.ts
//   (written by)         scripts/build-cv-pdf.mjs, every time it regenerates the PDF
//
// Why a hash manifest and not just mtimes
// ---------------------------------------
// The obvious check — "is the PDF newer than en.json?" — cannot work as a CI gate. A `git clone`
// gives every file the same mtime to within a couple of milliseconds, in index order, and
// `src/assets/i18n/en.json` sorts *after* `src/assets/cv/CV_*.pdf`; a measured fresh clone put
// en.json ~2 ms newer than the PDF. So a pure mtime gate fails on every clean checkout (false
// positive), and once you widen it enough to stop that, it can no longer see a genuinely stale
// artifact (false negative), because a checkout rewrites all the mtimes anyway.
//
// So freshness is decided on content: the generator records a sha256 of every input in
// `scripts/cv-sources.lock.json`, and this check compares the current inputs against it. That is
// stable across checkouts, and it fails exactly when a source changed without the PDF being rebuilt
// — the failure that matters ("edited en.json, forgot `npm run cv:pdf`, opened a PR").
//
// The mtime rule is kept as a second, local-only signal so that `touch src/assets/i18n/en.json`
// (content unchanged, which the hashes cannot see) still fails loudly instead of silently passing.
// It only fires when a source is more than MTIME_SKEW_MS newer than the PDF, because that skew is
// what a checkout produces (measured: ~2 ms, so 1 s is a 500x margin).
import { createHash } from 'node:crypto';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

/** The artifact under guard. */
export const CV_PDF = './src/assets/cv/CV_Muhammad_Maulana_Yusuf.pdf';

/** Records the hashes the shipped PDF was generated from. Regenerated with the PDF itself. */
export const CV_MANIFEST = './scripts/cv-sources.lock.json';

/** Every input the PDF's content is drawn from, in the order the report names them. */
export const CV_SOURCES = ['./src/assets/i18n/en.json', './src/app/data/projects.ts'];

/** How much newer than the PDF a source may be before it counts as un-regenerated (checkout skew). */
export const MTIME_SKEW_MS = 1000;

const sha256 = async (file) =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex');

/** Current sha256 of every source, keyed by path. */
export async function sourceHashes() {
  const entries = await Promise.all(CV_SOURCES.map(async (file) => [file, await sha256(file)]));
  return Object.fromEntries(entries);
}

/**
 * Record the inputs the PDF was just built from. Called by the generator once the PDF is written,
 * so the manifest can never describe a PDF that does not exist.
 */
export async function writeManifest(extra = {}) {
  const manifest = { generatedFrom: await sourceHashes(), ...extra };
  await writeFile(CV_MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

/**
 * Decide whether the shipped PDF still matches its sources.
 *
 * @returns {Promise<{ok: boolean, reasons: string[], why: string, sources: object[]}>}
 *   `reasons` is empty exactly when the artifact is fresh; each entry is a sentence fit to print.
 */
export async function checkCvFreshness() {
  const reasons = [];
  const sources = [];

  const pdf = await stat(CV_PDF).catch(() => null);
  if (!pdf) {
    return {
      ok: false,
      reasons: [`${CV_PDF} is missing; run "npm run cv:pdf"`],
      why: 'missing PDF',
      sources,
    };
  }

  let manifest = null;
  try {
    manifest = JSON.parse(await readFile(CV_MANIFEST, 'utf8'));
  } catch {
    reasons.push(
      `${CV_MANIFEST} is missing or unreadable, so the PDF cannot be shown to match its sources; ` +
        'run "npm run cv:pdf" to regenerate both',
    );
  }

  const current = await sourceHashes();
  for (const file of CV_SOURCES) {
    const info = await stat(file);
    const recorded = manifest?.generatedFrom?.[file] ?? null;
    const contentChanged = recorded !== null && recorded !== current[file];
    const mtimeNewer = info.mtimeMs - pdf.mtimeMs > MTIME_SKEW_MS;
    sources.push({
      file,
      sha256: current[file],
      recorded,
      contentChanged,
      mtimeNewerMs: Math.round(info.mtimeMs - pdf.mtimeMs),
    });

    if (contentChanged) {
      reasons.push(
        `${file} changed after the PDF was generated (sha256 ${current[file].slice(0, 12)}… ` +
          `!= recorded ${String(recorded).slice(0, 12)}…)`,
      );
    } else if (mtimeNewer) {
      reasons.push(
        `${file} is ${Math.round(info.mtimeMs - pdf.mtimeMs)}ms newer than the PDF ` +
          '(same content, so this is a touch or an un-regenerated edit)',
      );
    }
  }

  return {
    ok: reasons.length === 0,
    reasons,
    why: reasons.length === 0 ? 'fresh' : `${reasons.length} reason(s)`,
    sources,
  };
}

/** Human-readable report, used by the CLI and by the e2e spec's failure message. */
export function describeFreshness(result) {
  const lines = [];
  lines.push(result.ok ? 'CV PDF is fresh.' : 'CV PDF is STALE.');
  lines.push(`  artifact: ${CV_PDF}`);
  lines.push(`  manifest: ${CV_MANIFEST}`);
  for (const source of result.sources) {
    const marks = [
      source.contentChanged ? 'CONTENT CHANGED' : 'content ok',
      `${source.mtimeNewerMs >= 0 ? '+' : ''}${source.mtimeNewerMs}ms vs PDF`,
    ].join(', ');
    lines.push(`  source:   ${source.file} (${marks})`);
  }
  if (!result.ok) {
    lines.push('');
    lines.push('  reasons:');
    for (const reason of result.reasons) lines.push(`   - ${reason}`);
    lines.push('');
    lines.push('  fix: npm run cv:pdf   (or "npm run build", whose prebuild step runs it)');
  }
  return lines.join('\n');
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  const result = await checkCvFreshness();
  const report = describeFreshness(result);
  if (result.ok) {
    console.log(report);
  } else {
    console.error(report);
    process.exitCode = 1;
  }
}
