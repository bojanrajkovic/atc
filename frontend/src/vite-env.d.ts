/// <reference types="vite/client" />

declare global {
  interface Window {
    __stores?: {
      runStore: typeof import('@/lib/stores/runs')['runStore']
      connectionStore: typeof import('@/lib/stores/connection')['connectionStore']
      uiStore: typeof import('@/lib/stores/ui')['uiStore']
      paletteStore: typeof import('@/lib/stores/palette')['paletteStore']
      poolKey: typeof import('@/lib/filters/pool')['poolKey']
    }
    /** Set in development builds only, like `__stores`. */
    eventDispatcher?: typeof import('@/lib/dispatcher')['eventDispatcher']
    /** The IDs of the elements that the page scrolled into view. An e2e test sets this. */
    __scrolledIds?: string[]
  }
}

export {}
