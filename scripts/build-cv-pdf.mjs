// Regenerates `src/assets/cv/CV_Muhammad_Maulana_Yusuf.pdf` from the site's own data.
//
//   npm run cv:pdf              compact CV, two pages maximum (the default, and what `prebuild` runs)
//   npm run cv:pdf -- --full    the previous long-form version (four pages)
//
// Sources of truth (nothing here is typed in by hand except the layout):
//   - src/assets/i18n/en.json     every sentence, label and measurement template
//   - src/app/data/projects.ts    the project shortlist, its links and its evidence figures
//
// The PDF is printed by Chromium from the exact HTML this script asserts on, so "the PDF contains
// the evidence-tier skills and the flagship projects" is checked before a byte is written. Compact
// mode is additionally held to its two-page budget and to the rule that no section heading may be
// the last line of a page.
//
// Requires the Playwright Chromium that the e2e suite already uses (npm ci installs it).
import zlib from 'node:zlib';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { chromium } from 'playwright';
import { CV_PDF, checkCvFreshness, describeFreshness, writeManifest } from './cv-freshness.mjs';

const I18N = './src/assets/i18n/en.json';
const DATA = './src/app/data/projects.ts';
const PKG = './package.json';
const OUT = CV_PDF;
const PREVIEW = './audit/cv-source.html';

const FULL = process.argv.includes('--full');
const MODE = FULL ? 'full' : 'compact';
/**
 * `prebuild` passes this. A build host without the Playwright browser (a plain `npm ci && npm run
 * build` on Vercel, for instance) must not be blocked by the PDF step: it degrades to a warning,
 * but only while the shipped PDF is still at least as new as its sources. Otherwise it fails loudly,
 * which is the same condition e2e/cv-pdf.spec.ts guards.
 */
const IF_POSSIBLE = process.argv.includes('--if-possible');

const MM = 3.779527559; // CSS px per millimetre at 96dpi
/** A4, used only to size the rendering viewport. Pagination itself is read back from the PDF. */
const PAGE = { width: 210 * MM, height: 297 * MM };

/**
 * Right-edge clearance for right-aligned text.
 *
 * What was actually wrong: `.row` is `display: flex; justify-content: space-between` and `.meta` is
 * `white-space: nowrap`, so the date / "Application · Verified" box ends exactly on the page
 * content-box edge (measured: metaRight == rowRight == bodyRight, inset 0px). Chrome prints by
 * clipping each page to that content box, and the final glyph's ink — the right stem of the "t" in
 * "Present", the bowl of the "d" in "Verified" — sits on the boundary, so the last pixel column is
 * shaved. At 200 dpi the rightmost ink column measured 1549px against a content edge of 1549.85px:
 * 0.85px of clearance, i.e. none, with 19–34 ink pixels stacked in the last two columns, which is
 * the signature of a severed glyph rather than a natural stroke ending.
 *
 * The earlier attempt widened the *page* right margin by 4px. That moved the content-box edge and
 * the text together, so the clearance stayed at zero — which is why it did not fix this.
 *
 * The fix has to inset the text's box *inside* the clip, not move both. ROW_RIGHT_INSET is that
 * inset, and the generator additionally asserts it (see "right-edge clearance" below) so it cannot
 * silently regress. 6px is double the one-pixel column that was being lost, which leaves room for
 * glyph overhang and renderer rounding at any raster resolution.
 */
const ROW_RIGHT_INSET = 6; // CSS px

const locales = JSON.parse(await readFile(I18N, 'utf8'));

/**
 * Load `src/app/data/projects.ts` without depending on the running Node's TypeScript support.
 *
 * `await import('../src/app/data/projects.ts')` works only on Node >= 22.18, where native type
 * stripping is enabled by default. CI pins Node 20, and there the bare import threw
 * `ERR_UNKNOWN_FILE_EXTENSION: Unknown file extension ".ts"`. Because it sat at module top level —
 * *before* the `--if-possible` Chromium fallback — it failed `prebuild` and with it the whole
 * `npm run build`, instead of degrading to "keep the shipped PDF", which is what that path is for.
 *
 * The data module imports nothing and contains only erasable TypeScript, so it is transpiled with
 * the TypeScript compiler that is already a devDependency (`npm ci` installs it) and evaluated from
 * a `data:` URL. That keeps `projects.ts` the single source of truth while making the generator work
 * on every Node this project can build with — 20.19 (Angular 21's floor), 22 and 24.
 */
async function loadProjectData() {
  const require = createRequire(import.meta.url);
  const { transpileModule, ModuleKind, ScriptTarget } = require('typescript');
  const source = await readFile(DATA, 'utf8');
  const { outputText } = transpileModule(source, {
    fileName: DATA,
    compilerOptions: { module: ModuleKind.ESNext, target: ScriptTarget.ES2022 },
  });
  const dataUrl = `data:text/javascript;base64,${Buffer.from(outputText, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

const { CV_PROJECTS, PROJECT_COUNTS } = await loadProjectData();

/** Resolve a dotted key path against the locale bundle ("projects.counts.entries"). */
function pick(path) {
  return path.split('.').reduce((node, key) => (node == null ? null : node[key]), locales);
}

const esc = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/** Interpolate the `{{name}}` placeholders the i18n templates use. */
function fill(template, params = {}) {
  return String(template).replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) =>
    params[key] === undefined ? '' : String(params[key]),
  );
}

/** Same shape the site's ProjectCard uses, so the figures match the web page exactly. */
function measurement(project) {
  const evidence = project.evidence;
  if (!evidence) return '';
  return fill(locales.projects.measurement[evidence.unit], {
    count: evidence.count.toLocaleString('en-US'),
    command: evidence.command,
    suites: evidence.suites ?? 0,
  });
}

/**
 * The two tiers the PDF prints — professional, then portfolio.
 *
 * The site keeps all three (DECISIONS.md D-057): the reviewed tier and the explanatory note only do
 * their job next to the other two cards, where a reader can see the boundary being drawn. On paper
 * they would be a disclaimer paragraph and a third list competing for lines a two-page budget does
 * not have, so the PDF states the two tiers it can actually defend on a page and drops the rest.
 * The supporting applications' disclosures are handled the same way: kept out of the compact
 * artefact by construction, and asserted to be gone rather than assumed to be.
 */
const TIERS = ['skills_tiers.professional', 'skills_tiers.portfolio'];

/** The three flagships, in shortlist order: the CLI, the live application and the package. */
const FLAGSHIP = CV_PROJECTS.filter((project) => project.tier === 'flagship');

/** Everything else, rolled up into one line in compact mode. */
const OTHER = CV_PROJECTS.filter((project) => project.tier !== 'flagship');

const PROJECTS_URL = 'www.mmylana.my.id/projects';

/**
 * The phone number, and the only place it exists.
 *
 * It is deliberately absent from `src/assets/i18n/*.json` and from every Angular component: the web
 * surfaces carry no phone number at all (DECISIONS.md D-014), so nothing here can leak into the
 * site, the sitemap or the JSON-LD `Person`. A recruiter who downloads the CV is the one reader who
 * needs to call, so the number belongs to the printed artefact — and to nothing else.
 */
const PHONE = '+6281292316096';

const byline = [
  locales.about.location,
  locales.about.email,
  PHONE,
  locales.about.linkedin,
  locales.about.github,
]
  .map(esc)
  .join(' · ');

function pageCss() {
  const size = FULL ? '14mm 14mm 12mm' : '12mm 12mm 10mm';
  const base = FULL ? 10 : 8.7;
  const lead = FULL ? 1.38 : 1.32;
  return `@page { size: A4; margin: ${size}; }
  * { box-sizing: border-box; }
  html { font-size: ${base}pt; }
  body {
    margin: 0;
    font-family: Helvetica, Arial, "Liberation Sans", sans-serif;
    color: #111;
    line-height: ${lead};
  }
  h1 { font-size: ${FULL ? 19 : 17}pt; margin: 0 0 1mm; letter-spacing: -0.2pt; }
  .role { font-size: ${FULL ? 11 : 10}pt; font-weight: 700; margin: 0 0 1.5mm; }
  .byline { font-size: 8.4pt; color: #333; margin: 0; }
  /* A section heading may never be the last line of a page: it travels with the block it introduces. */
  h2 {
    font-size: 8.6pt;
    text-transform: uppercase;
    letter-spacing: 0.9pt;
    margin: ${FULL ? '5mm' : '3.6mm'} 0 ${FULL ? '2mm' : '1.6mm'};
    padding-bottom: 0.9mm;
    border-bottom: 0.6pt solid #999;
    break-after: avoid;
    page-break-after: avoid;
    break-inside: avoid;
  }
  h3 { font-size: ${FULL ? 10 : 9.4}pt; margin: 0; break-after: avoid; page-break-after: avoid; }
  p { margin: 0 0 1.4mm; }
  ul { margin: 0 0 1.4mm; padding-left: 4.4mm; }
  li { margin: 0 0 0.7mm; }
  .item { margin-bottom: ${FULL ? '3.2mm' : '2.6mm'}; break-inside: avoid; page-break-inside: avoid; }
  /*
   * padding-right, not a page margin: this is what actually keeps the last glyph off the clip edge.
   * Without it the right-aligned .meta box ends flush on the content box and Chrome shaves its final
   * pixel column on every date and every "Application / Verified" label.
   */
  .row {
    display: flex;
    justify-content: space-between;
    gap: 4mm;
    align-items: baseline;
    padding-right: ${ROW_RIGHT_INSET}px;
  }
  .meta { font-size: 8.4pt; color: #333; white-space: nowrap; }
  .sub { font-size: 8.8pt; font-weight: 700; margin: 0.3mm 0 1mm; }
  .stack { font-size: 8.2pt; color: #333; font-family: "Courier New", monospace; }
  .note {
    font-size: 8.2pt;
    color: #333;
    border-left: 1.6pt solid #999;
    padding: 0.7mm 0 0.7mm 2.2mm;
    break-inside: avoid;
  }
  .tier { break-inside: avoid; page-break-inside: avoid; margin-bottom: ${FULL ? '2.6mm' : '1.8mm'}; }
  .tier-label {
    font-size: 8.8pt;
    font-weight: 700;
    margin: 0 0 0.6mm;
    break-after: avoid;
    page-break-after: avoid;
  }
  .chips { font-size: 8.4pt; margin: 0; }
  .link { font-size: 8.2pt; word-break: break-all; }
  .more { font-size: 8.3pt; margin-top: 1.6mm; }
  a { color: #111; }`;
}

// ------------------------------------------------------------------------ sections
const header = `<header>
  <h1>${esc(locales.about.name)}</h1>
  <p class="role">${esc(locales.about.title)}</p>
  <p class="byline">${byline}</p>
</header>`;

const about = `<section id="about">
  <h2 data-heading>${esc(locales.nav.about)}</h2>
  <p>${esc(locales.about.summary)}</p>
</section>`;

const availability = `<section id="availability">
  <h2 data-heading>${esc(locales.availability.title)}</h2>
  <ul>
    <li>${esc(locales.availability.remote)}</li>
    <li>${esc(locales.availability.timezone)}</li>
    <li>${esc(locales.availability.notice)}</li>
  </ul>
</section>`;

const experience = `<section id="experience">
  <h2 data-heading>${esc(locales.experience.title)}</h2>
  ${locales.experience.items
    .map(
      (job) => `<div class="item">
    <div class="row">
      <h3>${esc(job.role)}</h3>
      <span class="meta">${esc(job.period)}</span>
    </div>
    <p class="sub">${esc(job.company)} · ${esc(job.location)}</p>
    <ul>${(job.desc ?? []).map((line) => `<li>${esc(line)}</li>`).join('')}</ul>
  </div>`,
    )
    .join('')}
</section>`;

const skills = `<section id="skills">
  <h2 data-heading>${esc(locales.skills_tiers.title)}</h2>
  ${TIERS.map(
    (key) => `<div class="tier">
    <p class="tier-label">${esc(pick(key).label)}</p>
    <p class="chips">${pick(key).items.map(esc).join(' · ')}</p>
  </div>`,
  ).join('')}
</section>`;

const education = `<section id="education">
  <h2 data-heading>${esc(locales.education.title)}</h2>
  ${locales.education.items
    .map(
      (entry) => `<div class="item">
    <div class="row">
      <h3>${esc(entry.degree)}</h3>
      <span class="meta">${esc(entry.year)}</span>
    </div>
    <p class="sub">${esc(entry.school)} · ${esc(entry.location)}${
      entry.gpa ? ` · GPA ${esc(entry.gpa)}` : ''
    }</p>
    ${entry.desc ? `<p>${esc(entry.desc)}</p>` : ''}
  </div>`,
    )
    .join('')}
</section>`;

/**
 * The one rolled-up line for everything that is not a flagship: "6 more entries — 6 supporting live
 * applications — are listed at …".
 *
 * The playground URL is *not* an entry — it is the demo site of `@fetch-doctor`, already counted as
 * the flagship package — so it is deliberately absent from this sentence, and the entry count is
 * exactly the sum of the sub-counts by construction (6 + 0 = 6).
 *
 * The listed-only clause is emitted only when that count is non-zero. It is zero today (the only
 * listed entry, `apograph-agents`, is a flagship now), and "and 0 listed-only packages" is exactly
 * the kind of claim this project refuses to print: the sentence is assembled from the shortlist, so
 * re-adding a listed entry restores the clause instead of printing a stale one.
 */
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const listedClause =
  PROJECT_COUNTS.listedOnlyEntries > 0
    ? ` and ${plural(PROJECT_COUNTS.listedOnlyEntries, 'listed-only entry', 'listed-only entries')}`
    : '';
const MORE_ENTRIES_LINE =
  `${plural(OTHER.length, 'more entry', 'more entries')} — ` +
  `${plural(PROJECT_COUNTS.supportingApplications, 'supporting live application', 'supporting live applications')}` +
  `${listedClause} — are listed at ${PROJECTS_URL}.`;

/**
 * The published wording, spelled out independently of the `plural()` helper above. Asserting the
 * generated line against *this* is what makes the check non-circular: asserting the rendered page
 * against `MORE_ENTRIES_LINE` alone would have passed happily on "8 entries more —", which is
 * exactly the bug this guard exists to catch. If the shortlist ever changes the count, this line
 * must be re-decided deliberately rather than silently re-worded.
 */
const PUBLISHED_MORE_ENTRIES_LINE =
  `${OTHER.length} more entries — ${PROJECT_COUNTS.supportingApplications} supporting live applications ` +
  `— are listed at ${PROJECTS_URL}.`;
if (MORE_ENTRIES_LINE !== PUBLISHED_MORE_ENTRIES_LINE) {
  throw new Error(
    'the rolled-up project line no longer matches its published wording:\n' +
      `  generated: ${MORE_ENTRIES_LINE}\n` +
      `  published: ${PUBLISHED_MORE_ENTRIES_LINE}`,
  );
}

/** Compact project block: the three flagships in full, everything else as one line. */
const projectsCompact = `<section id="projects">
  <h2 data-heading>${esc(locales.projects.title)}</h2>
  ${FLAGSHIP.map((project) => {
    const item = locales.projects.items[project.id] ?? {};
    // The single disclosure kept in compact mode: the playground URL is a demo site, not the package.
    const note = project.id === 'fetch-doctor' ? (item.note ?? '') : '';
    return `<div class="item">
    <div class="row">
      <h3>${esc(project.name)}</h3>
      <span class="meta">${esc(locales.projects.kind[project.kind])} · ${esc(
        locales.projects.classification[project.classification],
      )}</span>
    </div>
    <p class="stack">${esc(project.stack)}</p>
    <p>${esc(item.summary)}</p>
    <p class="link">${esc(measurement(project))} · ${esc(project.primaryLink.url)}</p>
    ${note ? `<p class="note">${esc(note)}</p>` : ''}
  </div>`;
  }).join('')}
  <p class="more">${esc(MORE_ENTRIES_LINE)}</p>
</section>`;

/** Long form: every project, grouped, with every disclosure. */
const projectsFull = `<section id="projects">
  <h2 data-heading>${esc(locales.projects.title)}</h2>
  <p>${esc(locales.projects.subtitle)}</p>
  ${[
    [
      'flagship applications',
      CV_PROJECTS.filter((p) => p.tier === 'flagship' && p.kind === 'application'),
    ],
    ['flagship package', CV_PROJECTS.filter((p) => p.kind === 'package')],
    ['supporting', CV_PROJECTS.filter((p) => p.tier === 'supporting')],
    ['listed', CV_PROJECTS.filter((p) => p.tier === 'listed')],
  ]
    .map(([heading, entries]) => {
      if (entries.length === 0) return '';
      return `<h3 style="margin:2.4mm 0 1.2mm;font-size:9pt">${esc(heading)}</h3>
      ${entries
        .map((project) => {
          const item = locales.projects.items[project.id] ?? {};
          return `<div class="item">
        <div class="row">
          <h3>${esc(project.name)}</h3>
          <span class="meta">${esc(locales.projects.kind[project.kind])} · ${esc(
            locales.projects.classification[project.classification],
          )}</span>
        </div>
        <p class="stack">${esc(project.stack)}</p>
        <p>${esc(item.summary)}</p>
        <p class="note">${esc(measurement(project))}</p>
        ${item.note ? `<p class="note">${esc(locales.projects.disclosure_label)}: ${esc(item.note)}</p>` : ''}
        <p class="link">${esc(project.primaryLink.url)}${
          project.secondaryLinks.length
            ? ` · ${project.secondaryLinks.map((link) => esc(link.url)).join(' · ')}`
            : ''
        }</p>
      </div>`;
        })
        .join('')}`;
    })
    .join('')}
</section>`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(locales.about.name)} — ${esc(locales.about.title)}</title>
<style>${pageCss()}</style>
</head>
<body>
${header}
${about}
${experience}
${skills}
${FULL ? projectsFull : projectsCompact}
${education}
${availability}
</body>
</html>
`;

// ------------------------------------------------------------------- PDF read-back
// The page-break rules are a CSS contract, so the only honest way to verify them is to read the
// pages Chromium actually produced. This is a small text extractor for Chrome's own output: object
// table -> each page's /Resources /Font -> each font's /ToUnicode CMap -> the Tj/TJ operands in
// /Contents. zlib is a Node built-in, so this costs no dependency.
function pdfPagesText(pdf) {
  const raw = pdf.toString('latin1');
  const objects = new Map();
  for (const match of raw.matchAll(/(\d+)\s+0\s+obj([\s\S]*?)endobj/g)) {
    objects.set(Number(match[1]), match[2]);
  }

  const stream = (body) => {
    if (!body) return null;
    const start = body.indexOf('stream');
    if (start < 0) return null;
    let from = start + 'stream'.length;
    while (body[from] === '\r' || body[from] === '\n') from += 1;
    const end = body.indexOf('endstream', from);
    try {
      return zlib.inflateSync(Buffer.from(body.slice(from, end), 'latin1')).toString('latin1');
    } catch {
      return null;
    }
  };

  const cmap = (objectNumber) => {
    const body = objects.get(objectNumber) ?? '';
    const ref = body.match(/\/ToUnicode\s+(\d+)\s+0\s+R/);
    const table = ref ? stream(objects.get(Number(ref[1]))) : null;
    const map = new Map();
    if (!table) return map;
    for (const block of table.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
      for (const pair of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
        const hex = pair[2];
        let text = '';
        for (let i = 0; i < hex.length; i += 4)
          text += String.fromCharCode(Number.parseInt(hex.slice(i, i + 4), 16));
        map.set(Number.parseInt(pair[1], 16), text);
      }
    }
    for (const block of table.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
      for (const triple of block[1].matchAll(
        /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g,
      )) {
        const from = Number.parseInt(triple[1], 16);
        const to = Number.parseInt(triple[2], 16);
        const dst = Number.parseInt(triple[3], 16);
        for (let code = from; code <= to; code += 1)
          map.set(code, String.fromCharCode(dst + code - from));
      }
    }
    return map;
  };

  // Chrome writes `/Resources << … /Font << … >> >>` as a *direct* dictionary whose inner `>>`
  // closes before the outer one, so a lazy regex would truncate it. Scan the braces instead.
  const dictAt = (text, key) => {
    const at = text?.indexOf(`/${key}`) ?? -1;
    if (at < 0) return '';
    let index = at + key.length + 1;
    while (index < text.length && /\s/.test(text[index])) index += 1;
    if (text.startsWith('<<', index)) {
      let depth = 0;
      for (let cursor = index; cursor < text.length; ) {
        if (text.startsWith('<<', cursor)) {
          depth += 1;
          cursor += 2;
        } else if (text.startsWith('>>', cursor)) {
          depth -= 1;
          cursor += 2;
          if (depth === 0) return text.slice(index, cursor);
        } else cursor += 1;
      }
      return text.slice(index);
    }
    const ref = text.slice(index).match(/^(\d+)\s+0\s+R/);
    return ref ? (objects.get(Number(ref[1])) ?? '') : '';
  };

  // Page order comes from the page tree, so it matches what a reader shows.
  const pageOrder = [];
  for (const body of objects.values()) {
    if (!/\/Type\s*\/Pages/.test(body)) continue;
    const kids = body.match(/\/Kids\s*\[([^\]]*)\]/);
    if (!kids) continue;
    for (const ref of kids[1].matchAll(/(\d+)\s+0\s+R/g)) pageOrder.push(Number(ref[1]));
  }
  if (pageOrder.length === 0) {
    for (const [number, body] of objects) {
      if (/\/Type\s*\/Page[^s]/.test(body)) pageOrder.push(number);
    }
    pageOrder.sort((a, b) => a - b);
  }

  return pageOrder.map((pageNumber) => {
    const body = objects.get(pageNumber) ?? '';
    const resources = dictAt(body, 'Resources');
    const fontDict = dictAt(resources, 'Font');
    const fonts = new Map();
    for (const ref of fontDict.matchAll(/\/([A-Za-z0-9]+)\s+(\d+)\s+0\s+R/g)) {
      const fontBody = objects.get(Number(ref[2])) ?? '';
      const map = cmap(Number(ref[2]));
      fonts.set(ref[1], {
        map,
        wide:
          /\/Subtype\s*\/Type0/.test(fontBody) || (map.size > 0 && Math.max(...map.keys()) > 255),
      });
    }

    const contentRef = body.match(/\/Contents\s*(\d+)\s+0\s+R|\/Contents\s*\[([^\]]*)\]/);
    let content = '';
    if (contentRef?.[1]) content = stream(objects.get(Number(contentRef[1]))) ?? '';
    else if (contentRef?.[2]) {
      for (const ref of contentRef[2].matchAll(/(\d+)\s+0\s+R/g)) {
        content += stream(objects.get(Number(ref[1]))) ?? '';
      }
    }

    let font = null;
    let out = '';
    const token =
      /\/([A-Za-z0-9]+)\s+[\d.]+\s+Tf|\((?:\\.|[^()\\])*\)|<([0-9A-Fa-f\s]+)>|ET|T\*|Td|TD/g;
    for (const match of content.matchAll(token)) {
      const lexeme = match[0];
      if (lexeme.endsWith('Tf')) font = match[1];
      else if (lexeme === 'ET') out += '\n';
      // Chrome positions every glyph with Td/TD, so those are not word boundaries — the space
      // glyphs in the operands are. Only ET (end of text object) starts a new line.
      else if (lexeme === 'T*' || lexeme === 'Td' || lexeme === 'TD') continue;
      else if (lexeme.startsWith('(')) out += lexeme.slice(1, -1).replace(/\\(.)/g, '$1');
      else if (match[2]) {
        const entry = fonts.get(font);
        if (!entry) continue;
        const hex = match[2].replace(/\s/g, '');
        const bytes = Buffer.from(hex.length % 2 === 0 ? hex : `${hex}0`, 'hex');
        if (entry.wide) {
          for (let i = 0; i + 1 < bytes.length; i += 2) {
            out += entry.map.get(bytes.readUInt16BE(i)) ?? '';
          }
        } else {
          for (const byte of bytes) out += entry.map.get(byte) ?? '';
        }
      }
    }
    return out
      .split('\n')
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  });
}

/** Is the shipped PDF older than any of the files it is generated from? */

// ------------------------------------------------------------------ assertions
/** Every string that must survive into the PDF, checked against the rendered document. */
const required = [
  locales.about.name,
  locales.about.email,
  // The phone number exists only here: if it ever stops being printed, the CV loses the one contact
  // detail a paper copy cannot get from a link, so it is asserted like any other claim.
  PHONE,
  locales.nav.about,
  locales.experience.title,
  locales.experience.items[0].role,
  locales.experience.items.at(-1).role,
  locales.skills_tiers.title,
  ...TIERS.flatMap((key) => [pick(key).label, ...pick(key).items]),
  locales.projects.title,
  locales.education.title,
  locales.education.items[0].school,
  // Availability moved below Education, but it is still on the page and still says all three things.
  locales.availability.title,
  locales.availability.remote,
  locales.availability.timezone,
  locales.availability.notice,
];

if (FULL) {
  required.push(
    ...CV_PROJECTS.flatMap((project) => [
      project.name,
      project.primaryLink.url,
      measurement(project),
      locales.projects.items[project.id]?.summary ?? '',
    ]),
  );
} else {
  required.push(
    ...FLAGSHIP.flatMap((project) => [
      project.name,
      project.stack,
      project.primaryLink.url,
      measurement(project),
      locales.projects.items[project.id]?.summary ?? '',
    ]),
    PROJECTS_URL,
    // The rolled-up line is asserted whole: its exact wording is a published claim (6 entries = 6
    // supporting applications, playground URL excluded, no listed-only entries left), so drift must
    // fail the build rather than ship.
    MORE_ENTRIES_LINE,
  );
}

let browser;
try {
  browser = await chromium.launch();
} catch (error) {
  if (!IF_POSSIBLE) throw error;
  // No browser on this host (a plain `npm ci && npm run build` on Vercel, say). Keeping the
  // shipped PDF is fine, but only while it still matches its sources — decided by the same
  // contract `npm run cv:check` and e2e/cv-pdf.spec.ts enforce, not by mtime alone.
  const freshness = await checkCvFreshness();
  if (!freshness.ok) {
    console.error(
      `cv:pdf skipped: no Chromium available (${String(error.message).split('\n')[0]}) and the\n` +
        `shipped PDF is stale. Install the Playwright browser or run "npm run cv:pdf" on a\n` +
        `machine that has it.\n\n${describeFreshness(freshness)}`,
    );
    process.exit(1);
  }
  console.warn(
    `cv:pdf skipped: no Chromium available; keeping the shipped PDF, which still matches its sources.`,
  );
  process.exit(0);
}

try {
  const page = await browser.newPage({
    viewport: { width: Math.round(PAGE.width), height: Math.round(PAGE.height) },
  });
  await page.setContent(html, { waitUntil: 'load' });

  // textContent, not innerText: the headings are uppercased by CSS, and the assertion compares
  // against the locale values as authored.
  const text = await page.evaluate(() => document.body.textContent.replace(/\s+/g, ' '));
  const missing = required.filter((value) => !text.includes(String(value).replace(/\s+/g, ' ')));
  if (missing.length > 0) {
    throw new Error(
      `the rendered CV is missing ${missing.length} required string(s):\n- ${missing.join('\n- ')}`,
    );
  }

  // The PDF prints two tiers and no explanatory note. Asserting the rendered shape (not the
  // `required` list, which would pass on a page that also printed the third tier) is what keeps the
  // removal from silently reverting: a stray `not_claimed` block or the note paragraph costs lines a
  // two-page budget cannot spare, and TypeScript missing from the *professional* list would quietly
  // drop the claim that both Angular roles were TypeScript work.
  const renderedTiers = await page.evaluate(() =>
    Array.from(document.querySelectorAll('#skills .tier')).map((tier) => ({
      label: tier.querySelector('.tier-label')?.textContent?.trim() ?? '',
      items: Array.from(tier.querySelectorAll('.chips'))
        .map((chips) => chips.textContent.trim())
        .join(' '),
    })),
  );
  if (renderedTiers.length !== TIERS.length) {
    throw new Error(
      `the PDF must print exactly ${TIERS.length} skill tiers, found ${renderedTiers.length}: ` +
        JSON.stringify(renderedTiers.map((tier) => tier.label)),
    );
  }
  if (!renderedTiers[0].items.includes('TypeScript')) {
    throw new Error(
      `TypeScript is missing from the professional tier in the PDF; it reads: ${JSON.stringify(
        renderedTiers[0].items,
      )}`,
    );
  }
  const dropFromPdf = [locales.skills_tiers.not_claimed.label, locales.skills_tiers.note];
  const stillPrinted = dropFromPdf.filter((value) =>
    text.includes(String(value).replace(/\s+/g, ' ')),
  );
  if (stillPrinted.length > 0) {
    throw new Error(
      `the PDF must omit the web-only skills copy, but still prints:\n- ${stillPrinted.join('\n- ')}`,
    );
  }

  if (!FULL) {
    // Exactly one disclosure survives: the fetch-doctor playground note. The supporting
    // applications' disclosures are web-only, so the compact CV must carry none of them.
    const notes = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.note')).map((node) => node.textContent.trim()),
    );
    const strayNotes = notes.filter((note) => note.startsWith(locales.projects.disclosure_label));
    if (strayNotes.length > 0) {
      throw new Error(`compact CV still carries disclosure notes:\n- ${strayNotes.join('\n- ')}`);
    }
    if (notes.length !== 1 || !notes[0].includes('playground URL is a demo site')) {
      throw new Error(
        `compact CV must keep exactly the fetch-doctor playground note, found ${notes.length}: ${JSON.stringify(notes)}`,
      );
    }
    // The flagship CLI leads the project section, so it must be printed — the old rule excluded it.
    if (!text.includes('apograph-agents')) {
      throw new Error('compact CV must list the flagship CLI apograph-agents and does not');
    }
    // ...and the withdrawn unverified-claim disclosure must not have come back with it.
    if (text.includes('could not be reproduced') || text.includes('75–85%')) {
      throw new Error('compact CV still prints the withdrawn apograph fidelity disclosure');
    }
  }

  // Right-edge clearance. The page box is clipped at the content edge, so anything whose box ends
  // there loses its final pixel column. Measure, in the rendered document, how far the rightmost
  // right-aligned box actually stops short of the content edge, and refuse to print if it is not at
  // least the inset we asked for. This is the check that would have caught the original defect:
  // inking to the edge produced a "t" in "Present" and a "d" in "Verified" with a severed stem.
  const clearance = await page.evaluate(() => {
    const body = document.body;
    const style = getComputedStyle(body);
    const inner =
      body.getBoundingClientRect().right -
      Number.parseFloat(style.paddingRight || '0') -
      Number.parseFloat(style.borderRightWidth || '0');
    const boxes = Array.from(document.querySelectorAll('.row .meta, .meta')).map((node) =>
      node.getBoundingClientRect(),
    );
    if (boxes.length === 0) return { inset: null, count: 0 };
    const rightmost = Math.max(...boxes.map((box) => box.right));
    return { inset: inner - rightmost, count: boxes.length, inner, rightmost };
  });
  if (clearance.inset === null || clearance.count === 0) {
    throw new Error('no right-aligned .meta boxes were rendered, so right-edge clearance is unmet');
  }
  if (clearance.inset < ROW_RIGHT_INSET - 0.5) {
    throw new Error(
      `right-aligned text stops only ${clearance.inset.toFixed(2)}px short of the page content edge, ` +
        `needs at least ${ROW_RIGHT_INSET}px: the last glyph of every date and "… / Verified" label ` +
        'will be clipped. Widen .row padding-right.',
    );
  }

  await mkdir(dirname(OUT), { recursive: true });
  const pdf = await page.pdf({ format: 'A4', printBackground: false, preferCSSPageSize: true });

  const pageCount = Number.parseInt(
    (pdf.toString('latin1').match(/\/Count (\d+)/) ?? [])[1] ?? '0',
    10,
  );
  const limit = FULL ? 99 : 2;
  if (pageCount > limit) {
    throw new Error(
      `the CV printed ${pageCount} pages, over its ${limit}-page budget — tighten the copy or the layout`,
    );
  }

  // No section heading may be the last line of a page. `break-after: avoid` is the mechanism; this
  // reads the pages back and fails if any heading still ends up alone at the bottom of one.
  const headingLabels = await page.evaluate(() =>
    Array.from(document.querySelectorAll('h2[data-heading]')).map((heading) => ({
      text: heading.textContent.trim(),
      // `h2` is uppercased by CSS, so the printed line is the upper-cased label.
      printed: (getComputedStyle(heading).textTransform === 'uppercase'
        ? heading.textContent.trim().toUpperCase()
        : heading.textContent.trim()
      ).replace(/\s+/g, ' '),
    })),
  );
  const pages = pdfPagesText(pdf);
  if (process.env.CV_DEBUG) {
    for (const [index, lines] of pages.entries()) {
      console.log(`---- page ${index + 1} (${lines.length} lines) ----`);
      for (const line of lines) console.log(JSON.stringify(line));
    }
  }
  const stranded = [];
  for (const heading of headingLabels) {
    const pageIndex = pages.findIndex((lines) => lines.includes(heading.printed));
    if (pageIndex < 0) {
      stranded.push(`${heading.text} (not found in the printed text)`);
      continue;
    }
    const lines = pages[pageIndex];
    if (lines[lines.length - 1] === heading.printed) {
      stranded.push(`${heading.text} (last line of page ${pageIndex + 1})`);
    }
  }
  if (stranded.length > 0) {
    throw new Error(
      `a section heading is stranded at the bottom of a page:\n- ${stranded.join('\n- ')}`,
    );
  }
  if (pages.length !== pageCount) {
    throw new Error(`read back ${pages.length} pages from the PDF, /Count says ${pageCount}`);
  }

  // Deterministic bytes: Chromium stamps both dates with "now", which would make every build dirty
  // the working tree. Both strings have fixed width, so replacing them keeps every xref offset
  // valid. The stamp names the newest input, i.e. the data revision the PDF was built from.
  const inputs = await Promise.all([stat(I18N), stat(DATA), stat(PKG)]);
  const built = new Date(Math.max(...inputs.map((input) => input.mtimeMs)));
  const stamp = [
    built.getUTCFullYear(),
    String(built.getUTCMonth() + 1).padStart(2, '0'),
    String(built.getUTCDate()).padStart(2, '0'),
    String(built.getUTCHours()).padStart(2, '0'),
    String(built.getUTCMinutes()).padStart(2, '0'),
    String(built.getUTCSeconds()).padStart(2, '0'),
  ].join('');
  const stamped = Buffer.from(
    pdf.toString('latin1').replaceAll(/D:\d{14}\+00'00'/g, `D:${stamp}+00'00'`),
    'latin1',
  );

  await writeFile(OUT, stamped);
  // The manifest is written in the same breath as the artifact, so it can never describe a PDF
  // that was not written (or a PDF that was written from other inputs).
  await writeManifest({ mode: MODE, pages: pageCount });
  await mkdir(dirname(PREVIEW), { recursive: true });
  await writeFile(PREVIEW, html);

  console.log(`CV PDF written: ${OUT} [${MODE}]`);
  console.log(`  ${(stamped.length / 1024).toFixed(1)} KiB · ${pageCount} page(s)`);
  console.log(`  asserted ${required.length} strings from en.json + projects.ts`);
  console.log(
    FULL
      ? `  ${TIERS.length} evidence tiers · ${CV_PROJECTS.length} projects`
      : `  ${TIERS.length} evidence tiers · ${FLAGSHIP.length} flagship projects · ${OTHER.length} rolled into one line`,
  );
  console.log(
    `  ${headingLabels.length} headings read back from ${pages.length} page(s), none stranded at a page break`,
  );
  console.log(
    `  ${clearance.count} right-aligned labels stop ${clearance.inset.toFixed(2)}px short of the content edge (>= ${ROW_RIGHT_INSET}px required)`,
  );
} finally {
  await browser.close();
}
