import { test, expect, type Page } from '@playwright/test';

/**
 * Boot-time theme application.
 *
 * Bootstrap is blocked on the i18n bundle (`provideAppInitializer` awaits `translate.use('en')`),
 * so before the inline `<head>` script existed a returning dark-mode visitor watched a blank light
 * page for as long as that request took and then got a hard light-to-dark swap. The flash is
 * reproduced here by holding the i18n response open: the app must still be unrendered, and the
 * document must already be dark.
 */
async function holdI18n(page: Page): Promise<void> {
  // The request is never fulfilled, so the app initializer never resolves and nothing renders.
  await page.route('**/assets/i18n/*.json', () => undefined);
}

async function readBootState(page: Page) {
  return page.evaluate(() => ({
    hasDark: document.documentElement.classList.contains('dark'),
    colorScheme: document.documentElement.style.colorScheme,
    background: getComputedStyle(document.body).backgroundColor,
    rendered: Boolean(document.querySelector('#identity-heading')),
  }));
}

test('a stored dark preference paints dark before the app boots', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('preferred-mode', 'dark'));
  await holdI18n(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(700);

  const state = await readBootState(page);
  // The blocking initializer is still pending — this is the window the flash used to happen in.
  expect(state.rendered, 'the app rendered, so the i18n request was not held').toBe(false);
  expect(state.hasDark, 'the dark class is applied only after bootstrap').toBe(true);
  expect(state.colorScheme).toBe('dark');
  expect(state.background, 'the first paint is still a light surface').toBe('rgb(7, 9, 19)');
});

test('a stored light preference leaves the document light', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('preferred-mode', 'light'));
  await holdI18n(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(700);

  const state = await readBootState(page);
  expect(state.rendered).toBe(false);
  expect(state.hasDark).toBe(false);
  expect(state.background).toBe('rgb(248, 250, 252)');
});

test('a first visit with no stored preference stays light', async ({ page }) => {
  await holdI18n(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(700);

  const state = await readBootState(page);
  expect(state.rendered).toBe(false);
  expect(state.hasDark).toBe(false);
  expect(state.background).toBe('rgb(248, 250, 252)');
});

test('the inline script is the first script and runs before the bundle', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const order = await page.evaluate(() =>
    Array.from(document.querySelectorAll('script')).map((script) => ({
      src: script.getAttribute('src'),
      hasThemeCode: (script.textContent ?? '').includes('preferred-mode'),
    })),
  );

  // It must be parse-blocking in <head>: before every deferred bundle tag.
  const first = order[0];
  expect(first.src, 'an external script is loaded before the theme script').toBeNull();
  expect(first.hasThemeCode).toBe(true);
  expect(order.filter((entry) => entry.hasThemeCode)).toHaveLength(1);
});

test('the toggle still wins over the stored value once the app is running', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('preferred-mode', 'dark'));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#identity-heading')).toBeVisible({ timeout: 15_000 });
  expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true);

  await page.locator('app-theme-mode-toggle button').click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')))
    .toBe(false);
  expect(await page.evaluate(() => localStorage.getItem('preferred-mode'))).toBe('light');
});
