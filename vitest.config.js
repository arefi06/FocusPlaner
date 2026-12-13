import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(root, 'src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.js'],
    pool: 'forks',
    fileParallelism: false,
    restoreMocks: true,
    clearMocks: true,
    // Playwright smoke-тесты запускаются отдельно: playwright test.
    exclude: [...configDefaults.exclude, 'tests/e2e/**'],
  },
})
