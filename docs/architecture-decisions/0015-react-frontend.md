# 0015: React, Zustand, and shadcn on Base UI

**Status:** Accepted (2026-12-28). Replaces the choice of Svelte and shadcn-svelte in [ADR-0012](0012-frontend-stack.md).

## Context

ATC and airway, another project by the same author, both have a dashboard frontend. airway uses React with shadcn on Base UI. Two frameworks means two sets of components, lint tools, and habits to maintain.

The constraints from ADR-0012 still hold. The dashboard must handle bursts of events without redrawing everything. It ships as static files inside a Rust binary.

## Decision

- **React 19 with the React Compiler.** The compiler adds memoization at build time, so components don't call `useMemo` or `useCallback`. The run card still uses `memo`, so a new board doesn't re-render cards whose run didn't change.
- **shadcn components on Base UI.** shadcn copies component source into the repository. Base UI provides the behavior: focus, keyboard, and layering.
- **Zustand stores created outside React.** The WebSocket client and the event dispatcher write to them directly. Components subscribe with selectors, so a component re-renders only when the value it selected changes.
- **Motion** animates cards between columns. It measures layout changes, which CSS can't do.
- **cmdk** provides the command palette, because shadcn's `Command` component wraps it.
- **Biome** lints and formats every file. TypeScript checks types.

## Rejected alternatives

- **Staying on Svelte.** It works well, but it has fewer ready-made components, and the two projects can't share any.
- **MobX.** It tracks dependencies on its own, like Svelte's runes, so the stores would have changed less. The React Compiler assumes that values don't change in place, and MobX changes them in place.
- **React context for shared state.** Every consumer re-renders on every change, and code outside React can't write to it.
- **shadcn on Radix.** airway uses Base UI, and shadcn supports both.

## Consequences

- Stores never change data in place. Each update makes a new `Map`, because subscribers compare references.
- The dispatcher applies a whole batch of events in one store update. Otherwise every event in a burst would run every selector.
- The JavaScript bundle is larger, because it includes the React runtime.
- One tool lints and formats the frontend. ESLint and Prettier are gone.
