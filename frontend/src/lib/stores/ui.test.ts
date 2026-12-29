import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const root = document.documentElement

/** Loads a new copy of the store, as a page load would. */
async function loadStore() {
  vi.resetModules()
  return await import('./ui')
}

beforeEach(() => localStorage.clear())
afterEach(() => localStorage.clear())

describe('appearance settings', () => {
  it('defaults to radar, dark, and comfortable, which need no mode or density attribute', async () => {
    const { uiStore } = await loadStore()

    expect(uiStore.getState()).toMatchObject({
      theme: 'radar',
      mode: 'dark',
      density: 'comfortable',
    })
    expect(root.getAttribute('data-theme')).toBe('radar')
    expect(root.hasAttribute('data-mode')).toBe(false)
    expect(root.hasAttribute('data-density')).toBe(false)
  })

  it('restores saved settings and applies them to <html>', async () => {
    localStorage.setItem('atc-theme', 'violet')
    localStorage.setItem('atc-mode', 'light')
    localStorage.setItem('atc-density', 'compact')

    const { uiStore } = await loadStore()

    expect(uiStore.getState()).toMatchObject({ theme: 'violet', mode: 'light', density: 'compact' })
    expect(root.getAttribute('data-theme')).toBe('violet')
    expect(root.getAttribute('data-mode')).toBe('light')
    expect(root.getAttribute('data-density')).toBe('compact')
  })

  it('saves and applies each theme change', async () => {
    const { uiStore, THEMES } = await loadStore()

    for (const theme of THEMES) {
      uiStore.setState({ theme })
      expect(root.getAttribute('data-theme')).toBe(theme)
      expect(localStorage.getItem('atc-theme')).toBe(theme)
    }
  })

  it('toggles the mode, and removes the attribute for dark', async () => {
    const { uiStore } = await loadStore()

    uiStore.getState().toggleMode()
    expect(root.getAttribute('data-mode')).toBe('light')
    expect(localStorage.getItem('atc-mode')).toBe('light')

    uiStore.getState().toggleMode()
    expect(root.hasAttribute('data-mode')).toBe(false)
    expect(localStorage.getItem('atc-mode')).toBe('dark')
  })

  it('toggles the density, and removes the attribute for comfortable', async () => {
    const { uiStore } = await loadStore()

    uiStore.getState().toggleDensity()
    expect(root.getAttribute('data-density')).toBe('compact')
    expect(localStorage.getItem('atc-density')).toBe('compact')

    uiStore.getState().toggleDensity()
    expect(root.hasAttribute('data-density')).toBe(false)
    expect(localStorage.getItem('atc-density')).toBe('comfortable')
  })
})

describe('openRun', () => {
  it('forgets the job from an earlier call', async () => {
    const { uiStore } = await loadStore()

    uiStore.getState().openRun(1n, 10n)
    expect(uiStore.getState()).toMatchObject({ selectedRunId: 1n, selectedJobId: 10n })

    uiStore.getState().openRun(2n)
    expect(uiStore.getState()).toMatchObject({ selectedRunId: 2n, selectedJobId: null })
  })
})

describe('startClock', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime('2026-04-17T10:00:00Z')
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('updates nowMs once a second until stopped', async () => {
    const { uiStore, startClock } = await loadStore()
    const start = Date.now()
    expect(uiStore.getState().nowMs).toBe(start)

    const stop = startClock()
    vi.advanceTimersByTime(3000)
    expect(uiStore.getState().nowMs).toBe(start + 3000)

    stop()
    vi.advanceTimersByTime(3000)
    expect(uiStore.getState().nowMs).toBe(start + 3000)
    expect(vi.getTimerCount()).toBe(0)
  })
})
