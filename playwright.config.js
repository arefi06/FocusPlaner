import { defineConfig } from '@playwright/test'

// По умолчанию проверяем опубликованную версию. Для локальной сборки:
//   $env:SMOKE_BASE_URL = 'http://127.0.0.1:4173/FocusPlaner/'
// page_url из actions/deploy-pages может прийти без завершающего слэша,
// поэтому нормализуем его: относительный './' должен остаться в /FocusPlaner/.
const rawBaseURL =
  process.env.SMOKE_BASE_URL?.trim() ||
  'https://arefi06.github.io/FocusPlaner/'
const baseURL = `${rawBaseURL.replace(/\/+$/, '')}/`

// Используем установленный Chrome, чтобы не скачивать браузер Playwright.
// Если нужен встроенный Chromium: SMOKE_BROWSER_CHANNEL=chromium + playwright install chromium.
const channel = process.env.SMOKE_BROWSER_CHANNEL ?? 'chrome'

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.smoke.spec.js',
  timeout: 45_000,
  expect: { timeout: 7_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  use: {
    baseURL,
    headless: true,
    viewport: { width: 1440, height: 900 },
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    ...(channel ? { channel } : {}),
  },
})
