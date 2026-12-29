import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: ['vitest.config.unit.ts', 'vitest.config.browser.ts'],
    // Vitest ignores `coverage` in the project configs, so it's set here.
    coverage: {
      provider: 'v8',
      reporter: ['lcov'],
      reportsDirectory: 'coverage/vitest',
      include: ['src/App.tsx', 'src/{components,hooks,lib}/**/*.{ts,tsx}'],
      exclude: [
        'src/lib/types/**',
        // Copied from shadcn, and mostly wrappers around Base UI.
        'src/components/ui/**',
        'src/lib/test-utils/**',
      ],
    },
  },
})
