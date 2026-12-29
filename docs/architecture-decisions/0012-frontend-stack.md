# 0012: Svelte 5, Vite, Tailwind v4, and OKLCH

**Status:** Accepted (2026-05-23). [ADR-0015](0015-react-frontend.md) replaces Svelte and shadcn-svelte. The choices of Vite, Tailwind, and OKLCH still apply.

## Context

The dashboard shows data pushed from the server. It has to handle bursts of events without redrawing everything. It ships as static files inside a Rust binary, so there's no Node server in production. Each theme is built from a single hue.

## Decision

- **Svelte 5.** Runes update only the parts of the page that depend on a change.
- **Vite** builds a static bundle and forwards API requests to the Rust server in development.
- **shadcn-svelte** copies component source into the repository, so we can style it with our own tokens.
- **Tailwind v4** keeps design tokens in CSS and runs as a Vite plugin.
- **OKLCH** gives colors with the same lightness value the same apparent brightness. One hue variable can then drive a whole theme.
- **Biome** checks TypeScript. ESLint and Prettier check `.svelte` files, which Biome didn't support.

## Rejected alternatives

- **SvelteKit** adds server rendering, which a live dashboard doesn't need, and usually a Node server.
- **React** needs manual memoization to get the same fine-grained updates.
- **Vue** would have worked. We preferred Svelte's compile-time approach.
- **Tailwind v3** needs PostCSS and keeps tokens in JavaScript.
- **HSL and RGB** make colors of equal lightness look unequal. Yellow looks much brighter than blue.

## Consequences

- New stores use rune classes, not Svelte 4's `writable`.
- A test fails the build if a status color doesn't meet WCAG AA contrast.
- Two sets of lint tools are needed until Biome can fully replace the others.
