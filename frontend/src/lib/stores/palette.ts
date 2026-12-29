import { createStore } from 'zustand/vanilla'
import { runStore } from './runs'

const RECENT_KEY = 'atc.palette.recent'
const RECENT_LIMIT = 10

export interface PaletteState {
  readonly paletteOpen: boolean
  /** Kept when the palette closes, so reopening it shows the last search. */
  readonly paletteQuery: string
  /** Runs opened from the palette, most recent first. Kept for the browser session. */
  readonly recentRunIds: readonly bigint[]
  readonly subMenu: 'theme' | null

  open(): void
  close(): void
  toggle(): void
  setQuery(query: string): void
  recordRunVisit(id: bigint): void
  enterSubmenu(name: 'theme'): void
  exitSubmenu(): void
}

/** Loads the saved run IDs. Returns an empty list when storage throws, as in a sandboxed iframe. */
function loadRecentRunIds(): bigint[] {
  try {
    const saved = sessionStorage.getItem(RECENT_KEY)
    return saved === null ? [] : (JSON.parse(saved) as string[]).map(BigInt)
  } catch {
    return []
  }
}

export const paletteStore = createStore<PaletteState>()((set, get) => ({
  paletteOpen: false,
  paletteQuery: '',
  recentRunIds: loadRecentRunIds(),
  subMenu: null,

  open: () => set({ paletteOpen: true }),
  close: () => set({ paletteOpen: false, subMenu: null }),
  toggle: () => (get().paletteOpen ? get().close() : get().open()),
  setQuery: (paletteQuery) => set({ paletteQuery }),
  recordRunVisit: (id) =>
    set(({ recentRunIds }) => ({
      recentRunIds: [id, ...recentRunIds.filter((other) => other !== id)].slice(0, RECENT_LIMIT),
    })),
  enterSubmenu: (subMenu) => set({ subMenu }),
  exitSubmenu: () => set({ subMenu: null }),
}))

paletteStore.subscribe(({ recentRunIds }, previous) => {
  if (recentRunIds === previous.recentRunIds) return
  try {
    sessionStorage.setItem(RECENT_KEY, JSON.stringify(recentRunIds.map(String)))
  } catch {
    // Storage can throw here too. The palette works without saved runs.
  }
})

// Removes a recent run from the list when the run leaves the dashboard.
runStore.subscribe(({ runs }, previous) => {
  if (runs === previous.runs) return
  const { recentRunIds } = paletteStore.getState()
  const present = recentRunIds.filter((id) => runs.has(id))
  if (present.length < recentRunIds.length) paletteStore.setState({ recentRunIds: present })
})
