# MMYLANA — CV-First Developer Portfolio

[![Portfolio Quality CI](https://github.com/mmy-lana/cv-portfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/mmy-lana/cv-portfolio/actions)
![Angular](https://img.shields.io/badge/Angular-v21.2-dd0031?style=for-the-badge&logo=angular)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4.0-38bdf8?style=for-the-badge&logo=tailwind-css)
![TypeScript](https://img.shields.io/badge/TypeScript-v5.9-3178c6?style=for-the-badge&logo=typescript)
![Automated accessibility](https://img.shields.io/badge/axe--core_automated_scans-0_violations-blue?style=for-the-badge)
![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)

> **Live Demo:** [https://www.mmylana.my.id](https://www.mmylana.my.id)

An enterprise-grade developer portfolio built with **Modern Angular v21**, **Zoneless Signals**, **Tailwind CSS v4**, **WebGL Shaders**, and **Atomic Component Architecture**.

The site is **CV-first**: the homepage is the CV itself, and the nine interactive presentations are an optional gallery one click away.

| Route       | Purpose                                                                    | Source                      |
| :---------- | :------------------------------------------------------------------------- | :-------------------------- |
| `/`         | The CV: identity, availability, selected work, experience, skills, CV PDF  | `components/pages/cv-home`  |
| `/projects` | Verified project records with reproducible measurements and live links     | `components/pages/projects` |
| `/themes`   | Gallery of the nine interactive theme presets (presentations, not the CV)  | `components/home-gate`      |
| `/<theme>`  | One full CV rendered in a single preset (e.g. `/minimalist`, `/cyberpunk`) | `components/themes/*`       |

Recruiter-facing content lives in `src/assets/i18n/{en,id,su}.json`; project records and their counts are derived from `src/app/data/projects.ts` rather than typed into templates.

---

## Theme Architecture & Presets

|   #    | Theme Name             | Light Mode Preset | Dark Mode Preset | Key Visual Feature                                         |
| :----: | :--------------------- | :---------------- | :--------------- | :--------------------------------------------------------- |
| **01** | **Minimalist Clean**   | Paper Light       | Onyx Dark        | Crisp typography, ATS-friendly print styles                |
| **02** | **Cyberpunk Neon**     | Matrix Day        | Neon Night       | Matrix green digital rain canvas & glitch effects          |
| **03** | **Glassmorphism**      | Frosted Crystal   | Obsidian Glass   | Soft glass UI, ambient floating spheres & glare spotlight  |
| **04** | **Eclipse Minimal**    | Solar Minimal     | Lunar Pitch      | Linear.app style cursor-tracking radial illumination       |
| **05** | **Retro Computer**     | IBM Cream 1984    | Hacker Terminal  | Interactive CLI terminal prompt & MS-DOS window frame      |
| **06** | **Gradient Flow**      | Sunrise Mesh      | Aurora Borealis  | 3D WebGL liquid mesh shader canvas                         |
| **07** | **Sidebar Navigation** | Enterprise Light  | Executive Dark   | Collapsible dashboard sidebar & hotkey shortcuts (`1`-`6`) |
| **08** | **Parallax Scrolling** | Horizon Light     | Deep Space       | GSAP ScrollTrigger multi-layered depth & 3D cursor tilt    |
| **09** | **Timeline Style**     | Blueprint White   | Charcoal Journey | Scroll-synchronized animated SVG career path line          |

---

## Production Ecosystem & Platforms

This CV hub is the **control plane** of a fully interlinked, cross-navigable ecosystem of live platforms:

| Platform                     | URL                                                                      | Content                                                           |
| :--------------------------- | :----------------------------------------------------------------------- | :---------------------------------------------------------------- |
| **CV Hub** (Active Domain)   | [https://www.mmylana.my.id](https://www.mmylana.my.id)                   | CV homepage + verified projects + theme gallery — this repository |
| **Flagship Project Catalog** | [https://portfolio.mmylana.my.id](https://portfolio.mmylana.my.id)       | Catalog of applications, devtools and packages                    |
| **Under The Hood Hub**       | [https://underthehood.mmylana.my.id](https://underthehood.mmylana.my.id) | AI-assisted engineering notes (provenance disclosed)              |

Every theme preset exposes cross-linked navigation to the **Flagship Project Catalog** and the **Under The Hood Hub** — via the global navbar, the mobile slide-out drawer, and the sidebar navigation ecosystem section — forming a single navigable mesh of portfolios, diagnostics, and engineering deep-dives. The CV homepage links the same two platforms through its footer grid.

---

## Key Technical Features

- **Angular 21 Primitives:** Built with Standalone Components, reactive `signal()`, `input()`, `output()`, and `@defer (on viewport)` lazy-loading blocks with linear shimmer loading skeletons.
- **Zoneless & High-FPS Canvas Execution:** 3D WebGL shaders and canvas particle loops run outside Angular change detection (`NgZone.runOutsideAngular`) so animation work stays off the change-detection path.
- **Interactive CLI Terminal:** Fully functional retro command parser (`cat experience`, `cat skills`, `help`, `clear`, `download-cv`).
- **Internationalization (i18n):** Instant translation switching between English (`EN`), Bahasa Indonesia (`ID`), and Basa Sunda (`SU`), plus a system-language `AUTO` mode, powered by `@ngx-translate`.
- **Accessibility & SEO:** Keyboard navigation with skip links and a focus-managed dossier dialog (`Tab` / `focus-visible` rings), `prefers-reduced-motion` support (including static canvas frames), Open-Graph social cards, `sitemap.xml`, and `schema.org/Person` JSON-LD structured data. Accessibility is verified by automated axe-core scans (WCAG 2.0/2.1 A+AA rule sets): one recorded run finished **96 passing test cases** — 72 route-level scans (12 routes × 3 language/mode states × 2 browser projects) plus 24 targeted assertions — with **0 violations**. That is a test-case count, not a route count or an audit count, and full WCAG 2.1 AA conformance has **not** been manually certified.
- **Unified Vector Icon System:** Every glyph — theme mode, navigation, sort toggles, and live ecosystem badges — is rendered by a single `app-cv-icon` atom with standardized Lucide-grade SVG paths (`viewBox 24x24`, `stroke="currentColor"`), inheriting color across all 9 theme presets and 18 sub-modes with zero emoji artifacts.
- **Ecosystem Interlinking:** Native cross-navigation to the project catalog and the AI-assisted notes hub from every theme preset, mobile drawer, and dossier modal.
- **Automated Testing Pipelines:** Comprehensive Playwright E2E accessibility suite (`@axe-core/playwright`) plus Lighthouse CI auditing of the production build artifact, integrated with GitHub Actions.

---

## 🛠️ Tech Stack

- **Framework:** [Angular v21](https://angular.dev) (Standalone, Signals, Functional Resolvers)
- **Styling:** [Tailwind CSS v4](https://tailwindcss.com) (CSS Variables, Modern `@theme`)
- **Graphics & Motion:** WebGL GLSL Shaders, HTML5 Canvas 2D, GSAP ScrollTrigger
- **Testing & QA:** [Playwright E2E](https://playwright.dev), `@axe-core/playwright` (WCAG 2.0/2.1 A+AA rule sets), [Lighthouse CI](https://github.com/GoogleChrome/lighthouse-ci)
- **Localization:** `@ngx-translate/core` & `@ngx-translate/http-loader`
- **Language:** TypeScript 5.9

---

## Local Development Setup

### Prerequisites

- **Node.js:** `>= 20.17.0` (or `>= 22.9.0` — required by the pinned `packageManager: npm@11`)
- **npm:** `>= 10.0.0`

### Installation & Run

1. **Clone the repository:**

   ```bash
   git clone https://github.com/mmy-lana/cv-portfolio.git
   cd cv-portfolio
   ```

2. **Install dependencies & Playwright browser:**

   ```bash
   npm install
   npx playwright install chromium
   ```

3. **Start local dev server:**

   ```bash
   npm start
   ```

   Navigate to `http://localhost:4200/`.

4. **Run Automated Audits & E2E Tests:**

   ```bash
   # Run the Playwright accessibility & contrast suite across every route
   npm run test:e2e

   # Run Lighthouse CI Performance & Core Web Vitals Audit against the production
   # build artifact in dist/ (see lighthouserc.json). For a manual audit of the
   # deployed site instead, run: npx lighthouse https://www.mmylana.my.id --view
   npm run test:lighthouse
   ```

5. **Production Build:**
   ```bash
   npm run build
   ```

---

## Known limitations

- **Unknown paths return HTTP 200.** The SPA fallback serves the application shell for any
  path, so a typo or a stale link shows the app rather than a 404. Deep links to real routes
  (`/projects`, `/themes`, `/<theme>`) work correctly; only the _error_ response is missing.
  This is a host/rewrite configuration issue, not a routing bug in the app.
- **The CV PDF is regenerated on build.** `prebuild` runs `npm run cv:pdf -- --if-possible`,
  so `npm run build` refreshes `src/assets/cv/CV_Muhammad_Maulana_Yusuf.pdf`. The generator is
  content-deterministic but not byte-deterministic (the embedded `CreationDate`/`ModDate`
  metadata changes). `npm run cv:check` compares _content_ freshness and is the gate that
  matters; `cv:check` runs **before** the build in CI so a PR that edits the CV copy without
  committing a regenerated artifact fails.
- **Dev-tree advisories.** `npm install` reports advisories in the development toolchain
  (Angular CLI, Playwright, Lighthouse). They do not ship to the browser bundle; CI audits
  **production** dependencies only (`npm audit --omit=dev --audit-level high`).

---

## Author & License

Developed by **Muhammad Maulana Yusuf**

- **Website:** [https://www.mmylana.my.id](https://www.mmylana.my.id)
- **GitHub:** [@mmy-lana](https://github.com/mmy-lana)
- **LinkedIn:** [muhammad-maulana-yusuf](https://linkedin.com/in/muhammad-maulana-yusuf)

Distributed under the **MIT License**.
