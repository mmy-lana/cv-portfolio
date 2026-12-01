import { execFileSync } from 'node:child_process';
import { test, expect } from '@playwright/test';

/**
 * The CV artifact itself (`npm run cv:pdf` regenerates it from en.json + projects.ts, and
 * `prebuild` runs it on every `npm run build`).
 *
 * The PDF used to be a hand-exported single page that predated the evidence tiers, the project
 * shortlist and the availability line — while the footer advertised it as "PDF · always current".
 * These assertions are what make that claim true: the file has to be a real PDF within the compact
 * two-page budget, it still has to match the data it is rendered from, and the homepage link has to
 * point at it.
 */
const PDF_PATH = '/assets/cv/CV_Muhammad_Maulana_Yusuf.pdf';

test('the shipped CV PDF is a real, regenerated document within its page budget', async ({
  request,
}) => {
  const response = await request.get(PDF_PATH);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/pdf');

  const body = await response.body();
  expect(body.subarray(0, 5).toString('latin1')).toBe('%PDF-');

  // Truncation guard, NOT a font-size proxy. The byte size of this document depends on which fonts
  // the build host embeds: measured 117,440 bytes on macOS (10 embedded Helvetica/Helvetica-Bold/
  // CourierNew subsets = 74.6% of the file) and 51,113 bytes on the Ubuntu CI runner, where the CSS
  // families resolve to Nimbus Sans / Liberation Mono and subset much smaller. Both are correct
  // renderings of the same two pages. The old floor was `> 60 KiB`, which encoded the macOS number
  // and failed the moment the suite first got to run on Linux. 20 KiB is well under either host's
  // output and still catches a truncated, empty or placeholder artifact.
  expect(body.length, 'the CV PDF is suspiciously small').toBeGreaterThan(20 * 1024);

  // Chrome writes the page tree uncompressed, so the page count is readable off the buffer.
  const pageTree = body.toString('latin1');
  const pages = Number.parseInt((pageTree.match(/\/Count (\d+)/) ?? [])[1] ?? '0', 10);
  expect(pages, 'the compact CV must stay inside its two-page budget').toBe(2);

  // The document has to be self-contained: a font program must be embedded, otherwise a viewer
  // without Helvetica renders a substituted face and the CV stops looking like the site. This is
  // platform-independent in a way the byte floor above is not.
  expect(
    /\/FontFile[23]?\s+\d+\s+0\s+R/.test(pageTree),
    'the CV PDF embeds no font program, so viewers will substitute fonts',
  ).toBe(true);
});

test('the homepage points its Download CV link at that file', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#identity-heading')).toBeVisible({ timeout: 15_000 });

  const heroLink = page.locator(`app-download-cv-btn a[href="${PDF_PATH.replace(/^\//, '')}"]`);
  await expect(heroLink).toHaveCount(1);
  await expect(heroLink).toHaveAttribute('download', 'CV_Muhammad_Maulana_Yusuf.pdf');

  const href = await heroLink.getAttribute('href');
  const response = await page.request.get(href as string);
  expect(response.status()).toBe(200);
});

test('the PDF still matches the data it is generated from', () => {
  // Runs the very command CI and the Vercel build command run (`npm run cv:check`), so a local
  // run cannot disagree with the gate. It compares sha256 of every source against
  // scripts/cv-sources.lock.json rather than raw mtimes: a fresh `git clone` writes en.json a
  // couple of milliseconds *after* the PDF, which made the old mtime comparison fail on a clean
  // checkout and pass on a genuinely stale artifact. Spawned rather than imported because
  // Playwright compiles specs to CommonJS, where the checker's ESM entry point cannot load.
  const run = (): { ok: boolean; report: string } => {
    try {
      const stdout = execFileSync(process.execPath, ['scripts/cv-freshness.mjs'], {
        encoding: 'utf8',
      });
      return { ok: true, report: stdout };
    } catch (error) {
      const failure = error as { stdout?: string; stderr?: string };
      return { ok: false, report: `${failure.stdout ?? ''}${failure.stderr ?? ''}` };
    }
  };

  const { ok, report } = run();
  expect(ok, report).toBe(true);
});

test('the footer still promises a current PDF', async ({ page }) => {
  // The claim this whole file exists to keep honest: `footer_grid.download.desc`.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('app-footer-grid .fg2-cell--download .fg2-desc')).toHaveText(
    'PDF · always current',
  );
});
