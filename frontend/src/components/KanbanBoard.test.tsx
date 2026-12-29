import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { poolKey } from '@/lib/filters/pool'
import { connectionStore } from '@/lib/stores/connection'
import { runStore } from '@/lib/stores/runs'
import { uiStore } from '@/lib/stores/ui'
import {
  createMockJob,
  createMockJobEvent,
  createMockRun,
  createMockRunEvent,
} from '@/lib/test-utils/factories'
import { applyJobEvent, applyRunEvent, resetStores } from '@/lib/test-utils/store'
import { KanbanBoard } from './KanbanBoard'

beforeEach(() => {
  resetStores()
  connectionStore.setState({ status: 'connected' })
})

const column = (name: string) => screen.getByRole('region', { name })
const cardIds = (name: string) =>
  within(column(name))
    .queryAllByRole('article')
    .map((card) => card.dataset.runId)

/** Returns the run IDs of the cards in the tab order. */
const tabStops = () =>
  [...document.querySelectorAll<HTMLElement>('.run-card-activate[tabindex="0"]')].map(
    (button) => button.closest<HTMLElement>('.run-card')?.dataset.runId,
  )
const focusedRun = () =>
  document.activeElement?.closest<HTMLElement>('.run-card')?.dataset.runId ?? null

const run = (id: bigint, overrides: Parameters<typeof createMockRun>[0] = {}) =>
  createMockRun({ id, createdAt: `2026-04-16T10:00:0${id}Z`, ...overrides })

describe('columns', () => {
  it('puts each run in the column for its status, with a count', () => {
    runStore
      .getState()
      .loadSnapshot(
        [
          run(1n),
          run(2n),
          run(3n, { status: 'InProgress' }),
          run(4n, { status: 'Completed', conclusion: 'Failure' }),
        ],
        [],
      )
    render(<KanbanBoard />)

    expect(cardIds('Queued')).toEqual(['1', '2'])
    expect(cardIds('In progress')).toEqual(['3'])
    expect(cardIds('Completed')).toEqual(['4'])
    expect(column('Queued').querySelector('[data-column-header]')?.textContent).toBe('Queued2')
  })

  it('updates when run and job events arrive', () => {
    runStore.getState().loadSnapshot([run(1n)], [])
    render(<KanbanBoard />)

    act(() => applyRunEvent(createMockRunEvent({ runId: 2n, displayTitle: 'New run' })))
    expect(within(column('Queued')).getByText('New run')).toBeTruthy()

    act(() => applyJobEvent(createMockJobEvent({ jobId: 9n, runId: 1n })))
    expect(screen.getByText('Jobs 0 of 1')).toBeTruthy()
  })

  it('drops a completed run when it passes the display TTL', () => {
    const now = Date.parse('2026-04-17T10:00:00Z')
    uiStore.setState({ nowMs: now })
    const completed = { status: 'Completed', completedAt: '2026-04-17T09:59:00Z' } as const
    runStore.getState().loadSnapshot([run(1n), run(2n, completed)], [], [], 120)
    render(<KanbanBoard />)
    expect(cardIds('Completed')).toEqual(['2'])

    act(() => uiStore.setState({ nowMs: now + 61_000 }))
    expect(cardIds('Completed')).toEqual([])
  })
})

describe('without runs', () => {
  it('says it is connecting until the first snapshot', () => {
    connectionStore.setState({ status: 'connecting' })
    render(<KanbanBoard />)
    expect(screen.getByText('Connecting…')).toBeTruthy()
  })

  it('says it is watching once connected, whether or not login is on', () => {
    render(<KanbanBoard />)
    expect(screen.getByText('Watching for runs.')).toBeTruthy()

    const identity = { login: 'octocat', repoCount: 3, reposRefreshedAt: '', stale: false }
    act(() => connectionStore.setState({ identity }))
    expect(screen.getByText('Watching for runs.')).toBeTruthy()
  })

  it('explains an empty board to a user who can see no repositories', () => {
    const identity = { login: 'octocat', repoCount: 0, reposRefreshedAt: '', stale: false }
    connectionStore.setState({ identity })
    render(<KanbanBoard />)
    expect(screen.getByText(/no monitored repositories are visible to you/)).toBeTruthy()
  })
})

describe('pool filter', () => {
  beforeEach(() => {
    runStore
      .getState()
      .loadSnapshot(
        [run(1n), run(2n), run(3n)],
        [
          createMockJob({ id: 1n, runId: 1n, labels: ['windows'] }),
          createMockJob({ id: 2n, runId: 2n, labels: ['linux', 'x64'] }),
          createMockJob({ id: 3n, runId: 3n, labels: ['x64', 'linux'] }),
        ],
      )
  })

  it('shows only runs with a job in the pool, until it is cleared', () => {
    uiStore.setState({ activePoolFilter: poolKey(['linux', 'x64']) })
    render(<KanbanBoard />)
    expect(screen.getByText('linux · x64')).toBeTruthy()
    expect(cardIds('Queued')).toEqual(['2', '3'])

    fireEvent.click(screen.getByRole('button', { name: 'Clear pool filter' }))
    expect(cardIds('Queued')).toEqual(['1', '2', '3'])
  })

  it('keeps the columns and the filter on screen when nothing matches', () => {
    uiStore.setState({ activePoolFilter: poolKey(['gpu']) })
    render(<KanbanBoard />)
    expect(cardIds('Queued')).toEqual([])
    expect(screen.getByRole('button', { name: 'Clear pool filter' })).toBeTruthy()
  })

  it('skips hidden cards when it sets the tab stop and handles arrow keys', () => {
    uiStore.setState({ activePoolFilter: poolKey(['linux', 'x64']) })
    render(<KanbanBoard />)
    expect(tabStops()).toEqual(['2'])

    fireEvent.focus(screen.getAllByRole('button', { name: /CI — main/ })[0] as HTMLElement)
    fireEvent.keyDown(screen.getByText('Queued', { selector: 'h2' }), { key: 'ArrowDown' })
    expect(focusedRun()).toBe('3')
  })
})

describe('keyboard navigation', () => {
  function renderFocused(runId: string) {
    runStore
      .getState()
      .loadSnapshot([run(1n), run(2n), run(3n, { status: 'Completed', conclusion: 'Success' })], [])
    render(<KanbanBoard />)
    const button = document.querySelector<HTMLElement>(
      `.run-card[data-run-id="${runId}"] .run-card-activate`,
    )
    act(() => button?.focus())
  }
  const press = (init: KeyboardEventInit) =>
    // fireEvent returns false when the handler called preventDefault.
    !fireEvent.keyDown(document.activeElement ?? document.body, init)

  it('starts with one tab stop, on the first card of the first non-empty column', () => {
    runStore.getState().loadSnapshot([run(2n, { status: 'InProgress' })], [])
    render(<KanbanBoard />)
    expect(tabStops()).toEqual(['2'])

    act(() => applyRunEvent(createMockRunEvent({ runId: 1n })))
    expect(tabStops()).toEqual(['1'])
  })

  it('moves focus and the tab stop together', () => {
    renderFocused('1')
    expect(press({ key: 'ArrowDown' })).toBe(true)
    expect(focusedRun()).toBe('2')
    expect(tabStops()).toEqual(['2'])

    // ArrowRight skips the empty middle column.
    press({ key: 'ArrowRight' })
    expect(focusedRun()).toBe('3')
    expect(tabStops()).toEqual(['3'])
  })

  it('keeps focus on the same card at the edge, and still prevents page scrolling', () => {
    renderFocused('2')
    expect(press({ key: 'ArrowDown' })).toBe(true)
    expect(focusedRun()).toBe('2')
  })

  it.each([
    { key: 'ArrowDown', metaKey: true },
    { key: 'ArrowDown', ctrlKey: true },
    { key: 'ArrowDown', altKey: true },
    { key: 'ArrowDown', shiftKey: true },
    { key: 'a' },
  ])('leaves %o to the browser', (init) => {
    renderFocused('1')
    expect(press(init)).toBe(false)
    expect(focusedRun()).toBe('1')
  })

  it('makes a card the tab stop when something other than an arrow key focuses it', () => {
    renderFocused('2')
    expect(tabStops()).toEqual(['2'])
  })
})

describe('focus when the focused card disappears', () => {
  const focus = (runId: string) =>
    act(() =>
      document
        .querySelector<HTMLElement>(`.run-card[data-run-id="${runId}"] .run-card-activate`)
        ?.focus(),
    )
  const start = (runId: bigint) =>
    act(() => applyRunEvent(createMockRunEvent({ runId, action: { type: 'InProgress' } })))

  beforeEach(() => {
    runStore.getState().loadSnapshot([run(1n), run(2n)], [])
    render(<KanbanBoard />)
  })

  it('follows the run to its new column', () => {
    focus('2')
    start(2n)
    expect(cardIds('In progress')).toEqual(['2'])
    expect(focusedRun()).toBe('2')
    expect(tabStops()).toEqual(['2'])
  })

  it('moves to the first card when the run is gone', () => {
    focus('2')
    act(() => runStore.setState({ runs: new Map([[1n, run(1n)]]) }))
    expect(focusedRun()).toBe('1')
    expect(tabStops()).toEqual(['1'])
  })

  it('leaves focus on <body> when the last run disappears', () => {
    focus('2')
    act(() => runStore.setState({ runs: new Map() }))
    expect(document.activeElement).toBe(document.body)
  })

  it("doesn't move focus that's outside the board", () => {
    const outside = document.body.appendChild(document.createElement('button'))
    focus('2')
    act(() => outside.focus())
    start(2n)
    expect(document.activeElement).toBe(outside)
    outside.remove()
  })
})
