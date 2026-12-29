import { defaultClientConditions } from 'vite'
import { defineConfig } from 'vitest/config'
import { reactPlugins } from './vite.config'

export default defineConfig({
  plugins: reactPlugins(),
  resolve: {
    tsconfigPaths: true,
    // msw's `browser` build replaces fetch. Its Node build runs mocked requests through real HTTP
    // parsers, whose timers break the tests that use fake timers.
    conditions: [...defaultClientConditions],
  },
  test: {
    name: 'unit',
    environment: 'jsdom',
    pool: 'threads',
    // On GitHub's runners, Vitest defaults to one worker and runs the suite serially.
    ...(process.env.CI ? { maxWorkers: 2 } : {}),
    // msw 3 ships ESM-only; jsdom's browser export condition nulls @mswjs/interceptors/ClientRequest unless inlined.
    server: { deps: { inline: [/msw/, /@mswjs\/interceptors/] } },
    setupFiles: ['./vitest.setup.unit.ts', './vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['src/**/*.browser.test.{ts,tsx}', 'e2e/**'],
  },
})
