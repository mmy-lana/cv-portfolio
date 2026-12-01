import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, ResolveFn, Routes } from '@angular/router';
import { Meta, Title } from '@angular/platform-browser';

import { HomeGate } from './components/home-gate/home-gate';
import { NotFound } from './components/not-found/not-found';
import { ThemeService } from './services/theme.service';
import { FaviconService } from './services/favicon.service';

export const themeResolver: ResolveFn<boolean> = (route: ActivatedRouteSnapshot) => {
  const themeId = route.data['themeId'];
  if (themeId) {
    inject(ThemeService).setTheme(themeId);
    inject(FaviconService).setFavicon(themeId);
  }
  return true;
};

/** Per-route document metadata so each URL presents a unique title/description. */
const routeMeta: Record<string, { title: string; description: string }> = {
  '': {
    title: 'Muhammad Maulana Yusuf — Frontend Developer',
    description:
      'Frontend Developer building enterprise applications for Indonesian banking and government systems — Angular and React, with automated accessibility checks, test suites and CI gates.',
  },
  themes: {
    title: 'Theme gallery — Muhammad Maulana Yusuf',
    description:
      'Nine presentation presets for the same CV: minimalist, cyberpunk, glassmorphism, dark, retro computer, gradient flow, sidebar navigation, parallax scrolling and timeline. The CV itself is on the homepage.',
  },
  'cover-letter': {
    title: 'Cover Letter Builder — Muhammad Maulana Yusuf',
    description:
      'Private, unlisted cover-letter builder. Not indexed, not linked from the CV, and not part of the published site.',
  },
  projects: {
    title: 'Projects — Muhammad Maulana Yusuf',
    description:
      'Verified live applications and published npm packages: two flagship applications, one flagship package, seven supporting live applications, and one listed-only package.',
  },
  minimalist: {
    title: 'Minimalist Clean CV — Muhammad Maulana Yusuf',
    description:
      'ATS-friendly minimalist CV layout with crisp typography in paper-light and onyx-dark presets.',
  },
  cyberpunk: {
    title: 'Cyberpunk Neon CV — Muhammad Maulana Yusuf',
    description:
      'Neon-futuristic CV theme with matrix digital rain, glitch effects, and terminal accents.',
  },
  glassmorphism: {
    title: 'Glassmorphism CV — Muhammad Maulana Yusuf',
    description: 'Frosted-glass CV theme with ambient floating spheres and a glare spotlight.',
  },
  dark: {
    title: 'Eclipse Minimal Dark CV — Muhammad Maulana Yusuf',
    description: 'High-contrast minimal CV theme with cursor-tracking radial luminescence.',
  },
  'retro-computer': {
    title: 'Retro Computer CV — Muhammad Maulana Yusuf',
    description:
      'MS-DOS-styled CV theme with an interactive CLI terminal and a working command parser.',
  },
  'gradient-flow': {
    title: 'Gradient Flow CV — Muhammad Maulana Yusuf',
    description: 'Animated WebGL liquid-mesh gradient CV theme with sunrise and aurora presets.',
  },
  'sidebar-navigation': {
    title: 'Dashboard Sidebar CV — Muhammad Maulana Yusuf',
    description:
      'Enterprise dashboard CV theme with collapsible sidebar navigation and hotkey shortcuts.',
  },
  'parallax-scrolling': {
    title: 'Parallax Scrolling CV — Muhammad Maulana Yusuf',
    description: 'Scroll-driven CV theme with GSAP ScrollTrigger depth layers and 3D cursor tilt.',
  },
  'timeline-style': {
    title: 'Timeline CV — Muhammad Maulana Yusuf',
    description: 'Timeline-based CV theme with a scroll-synchronized animated career path.',
  },
  '**': {
    title: 'Page not found — Muhammad Maulana Yusuf',
    description:
      'The page you were looking for does not exist. Return to the CV of Muhammad Maulana Yusuf, or browse the project list and the theme gallery.',
  },
};

/** Origin used for canonical and sitemap URLs. One deployment, one origin (vercel.json/environment). */
const SITE_ORIGIN = 'https://www.mmylana.my.id';

/**
 * Point `<link rel="canonical">` at the route that is actually being rendered. Before this, every
 * route inherited the homepage canonical baked into `index.html`, so `/projects` and the ten theme
 * presets each told a crawler they were a duplicate of `/` while `sitemap.xml` asked for them to be
 * indexed. The wildcard route canonicalises to the homepage: a 404 must never mint a canonical URL
 * for a path that does not exist.
 */
function setCanonicalPath(routePath: string): void {
  const document = inject(DOCUMENT);
  const href = routePath && routePath !== '**' ? `${SITE_ORIGIN}/${routePath}` : `${SITE_ORIGIN}/`;

  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export const metaResolver: ResolveFn<boolean> = (route: ActivatedRouteSnapshot) => {
  const routePath = route.routeConfig?.path ?? '';
  const meta = routeMeta[routePath];
  if (meta) {
    inject(Title).setTitle(meta.title);
    inject(Meta).updateTag({ name: 'description', content: meta.description });
  }
  setCanonicalPath(routePath);
  return true;
};

export const routes: Routes = [
  // `/` is the professional CV itself (DECISIONS.md D-050). The theme system is an
  // optional presentation gallery at `/themes`. Both new routes are lazy so the initial
  // bundle stays inside the build's size budget.
  {
    path: '',
    resolve: { meta: metaResolver },
    loadComponent: () => import('./components/pages/cv-home/cv-home').then((m) => m.CvHome),
  },
  { path: 'themes', component: HomeGate, resolve: { meta: metaResolver } },
  // Unlisted personal tool: never linked from the nav, the teaser, the footer or the sitemap, and
  // the component adds `<meta name="robots" content="noindex, nofollow">` for as long as it is
  // mounted. Lazy so it stays out of the initial bundle.
  {
    path: 'cover-letter',
    resolve: { meta: metaResolver },
    loadComponent: () =>
      import('./components/pages/cover-letter/cover-letter').then((m) => m.CoverLetter),
  },
  {
    path: 'projects',
    resolve: { meta: metaResolver },
    loadComponent: () => import('./components/pages/projects/projects').then((m) => m.ProjectsPage),
  },
  {
    path: 'minimalist',
    resolve: { theme: themeResolver, meta: metaResolver },
    data: { themeId: 'minimalist' },
    loadComponent: () =>
      import('./components/themes/minimalist/minimalist').then((m) => m.Minimalist),
  },
  {
    path: 'cyberpunk',
    resolve: { theme: themeResolver, meta: metaResolver },
    data: { themeId: 'cyberpunk' },
    loadComponent: () => import('./components/themes/cyberpunk/cyberpunk').then((m) => m.Cyberpunk),
  },
  {
    path: 'glassmorphism',
    resolve: { theme: themeResolver, meta: metaResolver },
    data: { themeId: 'glassmorphism' },
    loadComponent: () =>
      import('./components/themes/glassmorphism/glassmorphism').then((m) => m.Glassmorphism),
  },
  {
    path: 'dark',
    resolve: { theme: themeResolver, meta: metaResolver },
    data: { themeId: 'dark' },
    loadComponent: () => import('./components/themes/dark/dark').then((m) => m.Dark),
  },
  {
    path: 'retro-computer',
    resolve: { theme: themeResolver, meta: metaResolver },
    data: { themeId: 'retro-computer' },
    loadComponent: () =>
      import('./components/themes/retro-computer/retro-computer').then((m) => m.RetroComputer),
  },
  {
    path: 'gradient-flow',
    resolve: { theme: themeResolver, meta: metaResolver },
    data: { themeId: 'gradient-flow' },
    loadComponent: () =>
      import('./components/themes/gradient-flow/gradient-flow').then((m) => m.GradientFlow),
  },
  {
    path: 'sidebar-navigation',
    resolve: { theme: themeResolver, meta: metaResolver },
    data: { themeId: 'sidebar-navigation' },
    loadComponent: () =>
      import('./components/themes/sidebar-navigation/sidebar-navigation').then(
        (m) => m.SidebarNavigation,
      ),
  },
  {
    path: 'parallax-scrolling',
    resolve: { theme: themeResolver, meta: metaResolver },
    data: { themeId: 'parallax-scrolling' },
    loadComponent: () =>
      import('./components/themes/parallax-scrolling/parallax-scrolling').then(
        (m) => m.ParallaxScrolling,
      ),
  },
  {
    path: 'timeline-style',
    resolve: { theme: themeResolver, meta: metaResolver },
    data: { themeId: 'timeline-style' },
    loadComponent: () =>
      import('./components/themes/timeline-style/timeline-style').then((m) => m.TimelineStyle),
  },
  // Wildcard: render a real not-found view (with navigation) instead of a blank shell.
  { path: '**', component: NotFound, resolve: { meta: metaResolver } },
];
