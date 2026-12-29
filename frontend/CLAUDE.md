# Frontend

React 19, Zustand, shadcn on Base UI, Vite, and Tailwind v4. `docs/architecture/frontend-app.md` explains the connection protocol, stores, and focus handling. `.impeccable.md` has the design rules.

## Sharp edges

- End every `switch` over a generated union with a `default` that assigns to `never` and throws. Without it, an unexpected value from a test fixture or the network returns `undefined`. The broken render that follows looks like a store bug. The exception is the code that applies server events. It skips an unknown value, because throwing would discard the rest of the batch.
- Never change a store's data in place. Subscribers compare references, so an in-place change doesn't trigger a re-render.
- Don't add `useMemo` or `useCallback`. The React Compiler memoizes components and hooks.
- If the page stops responding after a test changes a store, look for a value of the wrong shape first.
- Use only `import type` in `src/lib/test-utils/factories.ts`. Playwright can't resolve `@/` for value imports, and neither Vitest nor `tsc` reports the problem.
- In e2e specs, import `test` and `expect` from `e2e/lib/fixtures.ts`. Importing them from `@playwright/test` records no coverage.
- Compare run IDs, not URL strings, when syncing `?run=` with `selectedRunId`. Two encodings of one URL would add an extra history entry.
- Leave the copied shadcn components in `src/components/ui/` unmodified so they can be updated. Set their colors with the tokens in `app.css`.
- Style a link as a button with `<a className={buttonVariants(…)}>`. `<Button render={<a />}>` gives the link `role="button"`, so screen readers announce a button.
- Don't put `outline-none` and `focus-visible:outline-2` on the same element. In Tailwind v4, `outline-none` also turns off the focus outline.

## Tests

- Name a test `*.browser.test.tsx` if it needs real animation, computed styles, or `requestAnimationFrame`. Everything else runs in jsdom.
- Call `resetStores` between tests that change a store. Tests that check styles must also import `app.css`.
- Test behavior. Don't write tests that search source files for text.
