import { playwright } from '@vitest/browser-playwright'
import { defineConfig } from 'vitest/config'
import { reactPlugins } from './vite.config'

export default defineConfig({
  plugins: reactPlugins(),
  resolve: { tsconfigPaths: true },
  test: {
    name: 'browser',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.browser.test.{ts,tsx}'],
    exclude: ['e2e/**'],
    // Vitest picks one worker on GitHub's runners, which runs the suite serially.
    ...(process.env.CI ? { maxWorkers: 2 } : {}),
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
})
