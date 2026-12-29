import '@/app.css'

import { act, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { runStore } from '@/lib/stores/runs'
import { uiStore } from '@/lib/stores/ui'
import { createMockJob, createMockRun, createMockRunner } from '@/lib/test-utils/factories'
import { resetStores } from '@/lib/test-utils/store'
import type { WorkflowRun } from '@/lib/types/generated/WorkflowRun'
import { RunCard } from './RunCard'

afterEach(async () => {
  resetStores()
  vi.restoreAllMocks()
  // Otherwise the pointer can still be over the card when the next test starts.
  await userEvent.unhover(document.body)
})

function renderCard(overrides: Partial<WorkflowRun> = {}) {
  const run = createMockRun({ status: 'InProgress', ...overrides })
  const job = createMockJob({ runId: run.id, runner: createMockRunner() })
  runStore.getState().loadSnapshot([run], [job])
  const { container } = render(<RunCard run={run} isTabStop />)
  const query = (selector: string) => {
    const element = container.querySelector<HTMLElement>(selector)
    if (element === null) throw new Error(`no ${selector}`)
    return element
  }
  return { run, card: query('.run-card'), query }
}

const peek = () => document.querySelector<HTMLElement>('.hover-peek-popover[data-open]')

describe('styles', () => {
  it('has a bar in the status color on its left edge', () => {
    const { query } = renderCard()
    const bar = getComputedStyle(query('[data-slot="card"]'), '::before')
    expect(bar.width).toBe('3px')
    expect(bar.left).toBe('0px')
    expect(bar.backgroundColor).toBe(getComputedStyle(query('.status-icon')).color)
  })

  it.each([
    ['InProgress', 'halo'],
    ['Queued', 'none'],
    ['Completed', 'none'],
  ] as const)('animates a card that is %s with %s', (status, animation) => {
    expect(getComputedStyle(renderCard({ status }).card).animationName).toBe(animation)
  })

  it('shows only the title and the duration in compact density', () => {
    const { query, card } = renderCard()
    const isVisible = (selector: string) => query(selector).checkVisibility()
    const details = ['.run-card-meta', '.run-card-progress', '.run-card-runner']
    expect(details.map(isVisible)).toEqual([true, true, true])
    const height = card.offsetHeight

    act(() => uiStore.getState().toggleDensity())
    expect(details.map(isVisible)).toEqual([false, false, false])
    expect(['.run-card-name', '.run-card-duration'].map(isVisible)).toEqual([true, true])
    expect(card.offsetHeight).toBeLessThan(height / 2)
  })
})

describe('peek', () => {
  it('opens when the pointer rests on the card, and closes when it leaves', async () => {
    const { card } = renderCard()
    await userEvent.hover(card)
    expect(peek()).toBeNull()
    await vi.waitFor(() => expect(peek()?.textContent).toContain('Steps complete'))
    expect(card.contains(peek())).toBe(false)

    await userEvent.unhover(card)
    await vi.waitFor(() => expect(peek()).toBeNull())
  })

  it('closes when a click opens the detail panel', async () => {
    const { card, run } = renderCard()
    await userEvent.hover(card)
    await vi.waitFor(() => expect(peek()).not.toBeNull())

    await userEvent.click(card)
    expect(uiStore.getState().selectedRunId).toBe(run.id)
    await vi.waitFor(() => expect(peek()).toBeNull())
  })

  it('opens the detail panel on Enter, although the card has no focus', async () => {
    const { card, run } = renderCard()
    await userEvent.hover(card)
    await vi.waitFor(() => expect(peek()).not.toBeNull())

    await userEvent.keyboard('{Enter}')
    expect(uiStore.getState().selectedRunId).toBe(run.id)
  })

  it('closes when the pointer moves onto it', async () => {
    const { card } = renderCard()
    card.style.width = '120px'
    await userEvent.hover(card)
    await vi.waitFor(() => expect(peek()).not.toBeNull())
    const { x, y, width, height } = (peek() as HTMLElement).getBoundingClientRect()

    const position = { x: x + width / 2, y: y + height / 2 }
    expect(card.contains(document.elementFromPoint(position.x, position.y))).toBe(false)
    await userEvent.hover(document.documentElement, { position })
    await vi.waitFor(() => expect(peek()).toBeNull())
  })

  it('lets a control with keyboard focus handle Enter', async () => {
    const onClick = vi.fn()
    render(
      <button type="button" onClick={onClick}>
        Other
      </button>,
    )
    const { card } = renderCard()
    await userEvent.hover(card)
    await vi.waitFor(() => expect(peek()).not.toBeNull())
    await userEvent.tab()
    expect(document.activeElement?.textContent).toBe('Other')

    await userEvent.keyboard('{Enter}')
    expect(onClick).toHaveBeenCalledOnce()
    expect(uiStore.getState().selectedRunId).toBeNull()
  })

  it('stays closed when the card gets keyboard focus', async () => {
    const { query } = renderCard()
    await userEvent.tab()
    expect(document.activeElement).toBe(query('.run-card-activate'))
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(peek()).toBeNull()
  })

  it('stays closed on a touch screen', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (media) => ({ matches: false, media }) as MediaQueryList,
    )
    const { card } = renderCard()
    await userEvent.hover(card)
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(peek()).toBeNull()
  })
})
