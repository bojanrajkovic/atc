# Frontend

Svelte 5, Vite, and Tailwind v4. `docs/architecture/frontend-app.md` explains the connection protocol, stores, and focus handling. `.impeccable.md` has the design rules.

## Sharp edges

- End every `switch` over a generated union with a `default` that assigns to `never` and throws. Without it, an unexpected value from a test fixture or the network returns `undefined`. The broken render that follows looks like a reactivity bug.
- If the page stops responding after a test changes a store, look for a value of the wrong shape first.
- Use only `import type` in `src/lib/test-utils/factories.ts`. Playwright can't resolve `$lib` for value imports, and neither Vitest nor `svelte-check` reports the problem.
- In e2e specs, import `test` and `expect` from `e2e/lib/fixtures.ts`. Importing them from `@playwright/test` records no coverage.
- Compare run IDs, not URL strings, when syncing `?run=` with `selectedRunId`. Two encodings of one URL would add an extra history entry.
- Leave copied shadcn-svelte components unmodified so they can be updated. Fix their colors in the alias layer in `app.css`.

## Tests

- Name a test `*.browser.test.ts` if it needs real animation, computed styles, or `requestAnimationFrame`. Everything else runs in jsdom.
- Reset store state in `beforeEach` in every browser test. Tests that check styles must also import `app.css`.
- Test behavior. Don't write tests that search source files for text.
