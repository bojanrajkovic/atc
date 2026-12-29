import '@/app.css'

import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { connectionStore } from '@/lib/stores/connection'
import { paletteStore } from '@/lib/stores/palette'
import { runStore } from '@/lib/stores/runs'
import { uiStore } from '@/lib/stores/ui'
import { createMockJob, createMockRun } from '@/lib/test-utils/factories'
import { resetStores } from '@/lib/test-utils/store'
import { CommandPalette } from './CommandPalette'
import { KanbanBoard } from './KanbanBoard'
import { RunDetailPanel } from './RunDetailPanel'

const first = createMockRun({ id: 1n, displayTitle: 'First' })
const second = createMockRun({ id: 2n, displayTitle: 'Second', status: 'InProgress' })

beforeEach(() => {
  resetStores()
  connectionStore.setState({ status: 'connected' })
  runStore.getState().loadSnapshot([first, second], [])
})

const focusedRun = () =>
  document.activeElement?.closest<HTMLElement>('.run-card')?.dataset.runId ?? null

describe('focus after the panel closes', () => {
  async function openAndClose(whileOpen: () => void = () => {}) {
    render(
      <>
        <KanbanBoard />
        <RunDetailPanel />
      </>,
    )
    await userEvent.click(screen.getByRole('button', { name: /^Second/ }))
    await waitFor(() =>
      expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true),
    )
    act(whileOpen)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }

  it('returns to the card', async () => {
    await openAndClose()
    expect(focusedRun()).toBe('2')
  })

  it('returns to the card in its new column when the run moved', async () => {
    await openAndClose(() =>
      runStore
        .getState()
        .loadSnapshot([first, { ...second, status: 'Completed', conclusion: 'Success' }], []),
    )
    expect(focusedRun()).toBe('2')
  })

  it('goes to the first card when the run is gone', async () => {
    await openAndClose(() => runStore.getState().loadSnapshot([first], []))
    expect(focusedRun()).toBe('1')
  })
})

it('scrolls to the selected job once, then clears the selected job', async () => {
  runStore.getState().loadSnapshot([first], [createMockJob({ id: 9n, runId: 1n })])
  const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
  uiStore.getState().openRun(1n, 9n)
  render(<RunDetailPanel />)

  await waitFor(() => expect(uiStore.getState().selectedJobId).toBeNull())
  expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'start', behavior: 'smooth' })
  expect((scrollIntoView.mock.contexts[0] as Element).id).toBe('job-9')
})

it('darkens the page once when the palette opens over the panel', async () => {
  uiStore.getState().openRun(1n)
  render(
    <>
      <RunDetailPanel />
      <CommandPalette />
    </>,
  )
  act(() => paletteStore.getState().open())

  const overlay = (slot: string) => document.querySelector(`[data-slot="${slot}"]`) as Element
  await waitFor(() => expect(overlay('dialog-overlay')).not.toBeNull())
  const background = (slot: string) => getComputedStyle(overlay(slot)).backgroundColor
  expect(background('sheet-overlay')).not.toBe('rgba(0, 0, 0, 0)')
  expect(background('dialog-overlay')).toBe('rgba(0, 0, 0, 0)')
})
