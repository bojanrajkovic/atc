import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockRun } from '@/lib/test-utils/factories'

const BLOCKED = () => {
  throw new DOMException('storage blocked', 'SecurityError')
}

/** Loads a new copy of the store, as a page load would. */
async function loadStore() {
  vi.resetModules()
  const { paletteStore } = await import('./palette')
  const { runStore } = await import('./runs')
  return { paletteStore, runStore }
}

beforeEach(() => sessionStorage.clear())
afterEach(() => {
  vi.restoreAllMocks()
  sessionStorage.clear()
})

describe('opening and closing', () => {
  it('starts closed and empty', async () => {
    const { paletteStore } = await loadStore()
    expect(paletteStore.getState()).toMatchObject({
      paletteOpen: false,
      paletteQuery: '',
      recentRunIds: [],
      subMenu: null,
    })
  })

  it('keeps the query across a close and a reopen, but not the submenu', async () => {
    const { paletteStore } = await loadStore()
    const { toggle, setQuery, enterSubmenu } = paletteStore.getState()
    toggle()
    setQuery('linux')
    enterSubmenu('theme')
    expect(paletteStore.getState()).toMatchObject({ paletteOpen: true, subMenu: 'theme' })

    toggle()
    expect(paletteStore.getState()).toMatchObject({ paletteOpen: false, subMenu: null })

    toggle()
    expect(paletteStore.getState()).toMatchObject({ paletteOpen: true, paletteQuery: 'linux' })
  })

  it('stays open when the submenu closes', async () => {
    const { paletteStore } = await loadStore()
    const { open, enterSubmenu, exitSubmenu } = paletteStore.getState()
    open()
    enterSubmenu('theme')
    exitSubmenu()
    expect(paletteStore.getState()).toMatchObject({ paletteOpen: true, subMenu: null })
  })
})

describe('recent runs', () => {
  it('puts the latest visit first, without duplicates', async () => {
    const { paletteStore } = await loadStore()
    for (const id of [1n, 2n, 1n]) paletteStore.getState().recordRunVisit(id)
    expect(paletteStore.getState().recentRunIds).toEqual([1n, 2n])
  })

  it('keeps the ten latest', async () => {
    const { paletteStore } = await loadStore()
    for (let id = 1n; id <= 12n; id++) paletteStore.getState().recordRunVisit(id)
    expect(paletteStore.getState().recentRunIds).toHaveLength(10)
    expect(paletteStore.getState().recentRunIds[0]).toBe(12n)
  })

  it('survives a page reload, including IDs above Number.MAX_SAFE_INTEGER', async () => {
    const first = await loadStore()
    first.paletteStore.getState().recordRunVisit(100n)
    first.paletteStore.getState().recordRunVisit(9007199254740993n)

    const second = await loadStore()
    expect(second.paletteStore.getState().recentRunIds).toEqual([9007199254740993n, 100n])
  })

  it('keeps saved runs until the first snapshot, then removes the ones that are gone', async () => {
    sessionStorage.setItem('atc.palette.recent', '["1","2"]')
    const { paletteStore, runStore } = await loadStore()
    expect(paletteStore.getState().recentRunIds).toEqual([1n, 2n])

    runStore.getState().loadSnapshot([createMockRun({ id: 2n })], [])
    expect(paletteStore.getState().recentRunIds).toEqual([2n])
  })

  it('starts empty when reading storage throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(BLOCKED)
    const { paletteStore } = await loadStore()
    expect(paletteStore.getState().recentRunIds).toEqual([])
  })

  it('still records visits when writing storage throws', async () => {
    const { paletteStore } = await loadStore()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(BLOCKED)
    paletteStore.getState().recordRunVisit(1n)
    expect(paletteStore.getState().recentRunIds).toEqual([1n])
  })
})
