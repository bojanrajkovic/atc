import '@/app.css'

import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { connectionStore } from '@/lib/stores/connection'
import { paletteStore } from '@/lib/stores/palette'
import { runStore } from '@/lib/stores/runs'
import { uiStore } from '@/lib/stores/ui'
import { createMockJob, createMockRun, createMockStep } from '@/lib/test-utils/factories'
import { resetStores } from '@/lib/test-utils/store'
import { CommandPalette } from './CommandPalette'
import { KanbanBoard } from './KanbanBoard'
import { RunDialog } from './RunDialog'

const first = createMockRun({ id: 1n, displayTitle: 'First' })
const second = createMockRun({ id: 2n, displayTitle: 'Second', status: 'InProgress' })

beforeEach(() => {
  resetStores()
  connectionStore.setState({ status: 'connected' })
  runStore.getState().loadSnapshot([first, second], [])
})

const focusedRun = () =>
  document.activeElement?.closest<HTMLElement>('.run-card')?.dataset.runId ?? null

describe('focus after the run dialog closes', () => {
  async function openAndClose(whileOpen: () => void = () => {}) {
    render(
      <>
        <KanbanBoard />
        <RunDialog />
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

it('opens the selected job and scrolls to it once, then clears the selected job', async () => {
  const jobs = [8n, 9n].map((id) => createMockJob({ id, runId: 1n, steps: [createMockStep()] }))
  runStore.getState().loadSnapshot([first], jobs)
  const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
  uiStore.getState().openRun(1n, 9n)
  render(<RunDialog />)

  await waitFor(() => expect(uiStore.getState().selectedJobId).toBeNull())
  expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'start', behavior: 'smooth' })
  expect((scrollIntoView.mock.contexts[0] as Element).id).toBe('job-9')
  const openRows = screen
    .getAllByRole('button', { expanded: true })
    .map((button) => button.closest('.job-row')?.id)
  expect(openRows).toEqual(['job-9'])
})

it("scrolls far enough to show the job's steps when the run is already open", async () => {
  const steps = Array.from({ length: 40 }, (_, i) =>
    createMockStep({ number: BigInt(i), name: `Step ${i}` }),
  )
  const jobs = [7n, 8n, 9n].map((id) => createMockJob({ id, runId: 1n, steps }))
  runStore.getState().loadSnapshot([first], jobs)
  uiStore.getState().openRun(1n)
  render(<RunDialog />)

  act(() => uiStore.setState({ selectedJobId: 9n }))
  const top = (selector: string) =>
    document.querySelector(selector)?.getBoundingClientRect().top ?? Number.NaN
  await waitFor(() => expect(top('#job-9')).toBeCloseTo(top('.job-timeline'), -1))
})

it('darkens the page once when the palette opens over the run dialog', async () => {
  uiStore.getState().openRun(1n)
  render(
    <>
      <RunDialog />
      <CommandPalette />
    </>,
  )
  act(() => paletteStore.getState().open())

  const backgrounds = () =>
    [...document.querySelectorAll('[data-slot="dialog-portal"]')].map((portal) => {
      const overlay = portal.querySelector('[data-slot="dialog-overlay"]') as Element
      const isRunDialog = portal.querySelector('.run-dialog') !== null
      return [isRunDialog, getComputedStyle(overlay).backgroundColor !== 'rgba(0, 0, 0, 0)']
    })
  await waitFor(() =>
    expect(backgrounds()).toEqual([
      [true, true],
      [false, false],
    ]),
  )
})
