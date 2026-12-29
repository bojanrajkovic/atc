import { createStore } from 'zustand/vanilla'
import type { PoolKey } from '@/lib/filters/pool'

export const THEMES = ['warm', 'radar', 'violet', 'pink'] as const

export type Theme = (typeof THEMES)[number]
export type Mode = 'dark' | 'light'
export type Density = 'compact' | 'comfortable'

export interface UIState {
  readonly theme: Theme
  readonly mode: Mode
  readonly density: Density
  readonly selectedRunId: bigint | null
  /** The job that the run dialog scrolls to. The dialog sets this to null after scrolling. */
  readonly selectedJobId: bigint | null
  readonly activePoolFilter: PoolKey | null
  /** The current time, updated once a second by `startClock`, so every card shares one timer. */
  readonly nowMs: number

  /** Opens the run dialog for `runId`. If `jobId` is given, the dialog scrolls to that job. */
  openRun(runId: bigint, jobId?: bigint | null): void
  toggleMode(): void
  toggleDensity(): void
}

export const uiStore = createStore<UIState>()((set) => ({
  theme: (localStorage.getItem('atc-theme') as Theme | null) ?? 'radar',
  mode: (localStorage.getItem('atc-mode') as Mode | null) ?? 'dark',
  density: (localStorage.getItem('atc-density') as Density | null) ?? 'comfortable',
  selectedRunId: null,
  selectedJobId: null,
  activePoolFilter: null,
  nowMs: Date.now(),

  openRun: (selectedRunId, selectedJobId = null) => set({ selectedRunId, selectedJobId }),
  toggleMode: () => set(({ mode }) => ({ mode: mode === 'dark' ? 'light' : 'dark' })),
  toggleDensity: () =>
    set(({ density }) => ({ density: density === 'comfortable' ? 'compact' : 'comfortable' })),
}))

/** Writes the appearance settings to `<html>`, where app.css reads them, and to localStorage. */
function applyAppearance({ theme, mode, density }: UIState): void {
  const root = document.documentElement
  root.setAttribute('data-theme', theme)
  // Dark and comfortable are the defaults in app.css and have no attribute.
  if (mode === 'light') root.setAttribute('data-mode', mode)
  else root.removeAttribute('data-mode')
  if (density === 'compact') root.setAttribute('data-density', density)
  else root.removeAttribute('data-density')

  localStorage.setItem('atc-theme', theme)
  localStorage.setItem('atc-mode', mode)
  localStorage.setItem('atc-density', density)
}

applyAppearance(uiStore.getState())
uiStore.subscribe((state, previous) => {
  if (
    state.theme !== previous.theme ||
    state.mode !== previous.mode ||
    state.density !== previous.density
  ) {
    applyAppearance(state)
  }
})

/** Updates `nowMs` once a second. Returns a function that stops it. */
export function startClock(): () => void {
  const interval = setInterval(() => uiStore.setState({ nowMs: Date.now() }), 1000)
  return () => clearInterval(interval)
}
