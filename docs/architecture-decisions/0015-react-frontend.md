# 0015: React, Zustand, and shadcn on Base UI

**Status:** Accepted (2026-12-28). Replaces the choice of Svelte and shadcn-svelte in [ADR-0012](0012-frontend-stack.md).

## Context

ATC and airway, another project by the same author, both have a dashboard frontend. airway uses React with shadcn on Base UI. Two frameworks mean two sets of components and lint tools to maintain.

The constraints from ADR-0012 still hold. The dashboard must handle bursts of events without redrawing everything. It ships as static files inside a Rust binary.

## Decision

- **React 19 with the React Compiler.** The compiler adds memoization at build time, so components don't call `useMemo` or `useCallback`. The run card still uses `memo`, so when the board re-renders, React skips cards whose run didn't change.
- **shadcn components on Base UI.** shadcn copies component source into the repository. Base UI handles focus, keyboard input, and layering.
- **Zustand stores created outside React.** The WebSocket client and the event dispatcher write to them directly. Components subscribe with selectors, so a component re-renders only when the value it selected changes.
- **Motion** animates cards between columns. It measures a card's old and new positions, because CSS can't animate an element that moves to a different parent.
- **cmdk** provides the command palette, because shadcn's `Command` component wraps it.
- **Biome** lints and formats every file. TypeScript checks types.

## Rejected alternatives

- **Staying on Svelte.** It works well, but it has fewer ready-made components, and the two projects can't share any.
- **MobX.** It tracks dependencies on its own, like Svelte's runes, so the stores would have changed less. The React Compiler assumes that values don't change in place, and MobX changes them in place.
- **React context for shared state.** Every consumer re-renders on every change, and code outside React can't write to it.
- **shadcn on Radix.** shadcn supports both Radix and Base UI, and airway already uses Base UI.

## Consequences

- The dispatcher applies a whole batch of events in one store update. Otherwise every event in a burst would run every selector.
- The JavaScript bundle is larger, because it includes the React runtime.
- Biome replaces ESLint and Prettier.
