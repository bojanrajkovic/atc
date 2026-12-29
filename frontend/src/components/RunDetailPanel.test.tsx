import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { connectionStore } from '@/lib/stores/connection'
import { runStore } from '@/lib/stores/runs'
import { uiStore } from '@/lib/stores/ui'
import {
  createMockJob,
  createMockRun,
  createMockRunner,
  createMockStep,
} from '@/lib/test-utils/factories'
import { resetStores } from '@/lib/test-utils/store'
import type { Job } from '@/lib/types/generated/Job'
import type { WorkflowRun } from '@/lib/types/generated/WorkflowRun'
import { RunDetailPanel } from './RunDetailPanel'

beforeEach(() => {
  resetStores()
  connectionStore.setState({ status: 'connected' })
})

function openPanel(overrides: Partial<WorkflowRun> = {}, jobs: Job[] = []) {
  runStore.getState().loadSnapshot([createMockRun({ id: 1n, ...overrides })], jobs)
  uiStore.getState().openRun(1n)
  render(<RunDetailPanel />)
  return screen.getByRole('dialog')
}

const field = (panel: HTMLElement, label: string) =>
  within(panel).getByText(label, { selector: 'dt' }).nextElementSibling?.textContent

describe('opening and closing', () => {
  it('is closed until a run is selected', () => {
    render(<RunDetailPanel />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([
    ['Escape', () => fireEvent.keyDown(document.body, { key: 'Escape' })],
    [
      'the close button',
      () => fireEvent.click(screen.getByRole('button', { name: 'Close detail panel' })),
    ],
  ])('closes with %s', async (_, close) => {
    openPanel()
    close()
    expect(uiStore.getState().selectedRunId).toBeNull()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('closes when its run disappears', async () => {
    openPanel()
    act(() => runStore.getState().clear())
    expect(uiStore.getState().selectedRunId).toBeNull()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('reopens after the user signs in again', async () => {
    openPanel()
    act(() => {
      connectionStore.setState({ status: 'unauthenticated' })
      runStore.getState().clear()
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    act(() => {
      runStore.getState().loadSnapshot([createMockRun({ id: 1n })], [])
      connectionStore.setState({ status: 'connected' })
    })
    expect(screen.getByRole('dialog')).toBeDefined()
  })

  it('clears a selection that never matched a run', () => {
    uiStore.getState().openRun(99n)
    render(<RunDetailPanel />)
    expect(uiStore.getState().selectedRunId).toBeNull()
  })
})

describe('contents', () => {
  it('describes the run', () => {
    const panel = openPanel(
      {
        displayTitle: 'Fix login',
        status: 'Completed',
        conclusion: 'TimedOut',
        headSha: 'c25ec9b0123',
        event: 'push',
        commitMessage: 'fix: login\n\nLong body',
        runStartedAt: '2026-04-17T10:00:00Z',
        updatedAt: '2026-04-17T10:02:14Z',
      },
      [createMockJob({ runner: createMockRunner({ name: 'runner-a' }) })],
    )

    expect(within(panel).getByRole('heading', { name: 'Fix login' })).toBeTruthy()
    expect(panel.querySelector('.panel-header [data-status-key]')).toHaveProperty(
      'dataset.statusKey',
      'TimedOut',
    )
    expect(field(panel, 'Commit')).toBe('c25ec9b')
    expect(field(panel, 'Event')).toBe('push')
    expect(field(panel, 'Triggered by')).toBe('fix: login')
    expect(field(panel, 'Duration')).toBe('2:14')
    expect(field(panel, 'Runner')).toBe('runner-a')
  })

  it('shows a dash for a missing value', () => {
    const panel = openPanel({ commitMessage: null, runStartedAt: null })
    expect(field(panel, 'Triggered by')).toBe('—')
    expect(field(panel, 'Started')).toBe('—')
    expect(field(panel, 'Runner')).toBe('—')
  })

  it('links to the run on GitHub in a new tab, with rel="noopener noreferrer"', () => {
    openPanel({ htmlUrl: 'https://github.com/o/r/actions/runs/1' })
    const link = screen.getByRole('link', { name: 'Go to run' })
    expect(link.getAttribute('href')).toBe('https://github.com/o/r/actions/runs/1')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('lists each job with its steps in order', () => {
    const panel = openPanel({}, [
      createMockJob({
        id: 5n,
        name: 'build',
        status: 'Completed',
        conclusion: 'Failure',
        startedAt: '2026-04-17T10:00:00Z',
        completedAt: '2026-04-17T10:01:05Z',
        steps: [
          createMockStep({
            number: 1n,
            name: 'Checkout',
            status: 'Completed',
            conclusion: 'Success',
            startedAt: '2026-04-17T10:00:00Z',
            completedAt: '2026-04-17T10:00:06Z',
          }),
          createMockStep({ number: 2n, name: 'Compile', status: 'Queued' }),
        ],
      }),
      createMockJob({ id: 6n, name: 'deploy' }),
    ])

    const build = panel.querySelector<HTMLElement>('#job-5')
    expect(build?.dataset.statusKey).toBe('Failure')
    expect(build?.style.getPropertyValue('--status-color')).toBe('var(--failed)')
    expect(build?.querySelector('.job-header')?.textContent).toContain('build1:05')

    const steps = [...(build?.querySelectorAll<HTMLElement>('ol > .step-item') ?? [])]
    expect(steps.map((step) => step.dataset.statusKey)).toEqual(['Success', 'Queued'])
    expect(steps[0]?.textContent).toContain('Checkout0:06')
    expect(steps[1]?.textContent).toContain('Compile')

    expect(panel.querySelector('#job-6 ol')).toBeNull()
  })
})
