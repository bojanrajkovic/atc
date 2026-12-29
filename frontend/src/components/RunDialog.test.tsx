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
import { RunDialog } from './RunDialog'

beforeEach(() => {
  resetStores()
  connectionStore.setState({ status: 'connected' })
})

function openDialog(overrides: Partial<WorkflowRun> = {}, jobs: Job[] = []) {
  runStore.getState().loadSnapshot([createMockRun({ id: 1n, ...overrides })], jobs)
  uiStore.getState().openRun(1n)
  render(<RunDialog />)
  return screen.getByRole('dialog')
}

const field = (dialog: HTMLElement, label: string) =>
  within(dialog).getByText(label, { selector: 'dt' }).nextElementSibling?.textContent

describe('opening and closing', () => {
  it('is closed until a run is selected', () => {
    render(<RunDialog />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([
    ['Escape', () => fireEvent.keyDown(document.body, { key: 'Escape' })],
    [
      'the close button',
      () => fireEvent.click(screen.getByRole('button', { name: 'Close run details' })),
    ],
  ])('closes with %s', async (_, close) => {
    openDialog()
    close()
    expect(uiStore.getState().selectedRunId).toBeNull()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('closes when its run disappears', async () => {
    openDialog()
    act(() => runStore.getState().clear())
    expect(uiStore.getState().selectedRunId).toBeNull()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('reopens after the user signs in again', async () => {
    openDialog()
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
    render(<RunDialog />)
    expect(uiStore.getState().selectedRunId).toBeNull()
  })
})

describe('contents', () => {
  it('describes the run', () => {
    const dialog = openDialog(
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

    expect(within(dialog).getByRole('heading', { name: 'Fix login' })).toBeTruthy()
    expect(dialog.querySelector('.run-header [data-status-key]')).toHaveProperty(
      'dataset.statusKey',
      'TimedOut',
    )
    expect(field(dialog, 'Commit')).toBe('c25ec9b')
    expect(field(dialog, 'Event')).toBe('push')
    expect(field(dialog, 'Triggered by')).toBe('fix: login')
    expect(field(dialog, 'Duration')).toBe('2:14')
    expect(field(dialog, 'Runner')).toBe('runner-a')
  })

  it('shows a dash for a missing value', () => {
    const dialog = openDialog({ commitMessage: null, runStartedAt: null })
    expect(field(dialog, 'Triggered by')).toBe('—')
    expect(field(dialog, 'Started')).toBe('—')
    expect(field(dialog, 'Runner')).toBe('—')
  })

  it('links to the run on GitHub in a new tab, with rel="noopener noreferrer"', () => {
    openDialog({ htmlUrl: 'https://github.com/o/r/actions/runs/1' })
    const link = screen.getByRole('link', { name: 'Go to run' })
    expect(link.getAttribute('href')).toBe('https://github.com/o/r/actions/runs/1')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })

  const steps = [
    createMockStep({
      number: 1n,
      name: 'Checkout',
      status: 'Completed',
      conclusion: 'Success',
      startedAt: '2026-04-17T10:00:00Z',
      completedAt: '2026-04-17T10:00:06Z',
    }),
    createMockStep({ number: 2n, name: 'Compile', status: 'Queued' }),
  ]
  const build = createMockJob({
    id: 5n,
    name: 'build',
    status: 'Completed',
    conclusion: 'Success',
    createdAt: '2026-04-17T09:59:48Z',
    startedAt: '2026-04-17T10:00:00Z',
    completedAt: '2026-04-17T10:01:05Z',
    steps,
  })
  const deploy = createMockJob({ id: 6n, name: 'deploy', createdAt: '2026-04-17T10:02:00Z' })
  const jobButton = (name: string) => screen.getByRole('button', { name: new RegExp(name) })
  const stepNames = () => screen.queryAllByRole('listitem').map((step) => step.textContent)

  it("shows each job's status, wait, and duration, and shows its steps when the user opens it", () => {
    const dialog = openDialog({}, [deploy, build])
    const rows = [...dialog.querySelectorAll<HTMLElement>('.job-row')]
    expect(rows.map((row) => row.id)).toEqual(['job-5', 'job-6'])
    expect(rows[0]?.dataset.statusKey).toBe('Success')
    expect(rows[0]?.style.getPropertyValue('--status-color')).toBe('var(--success)')
    expect(rows[0]?.textContent).toBe('Successbuildwaited 0:12 to start1:05')
    expect(stepNames()).toEqual([])

    fireEvent.click(jobButton('build'))
    expect(stepNames()).toEqual(['SuccessCheckout0:06', 'QueuedCompile—'])
  })

  it('shows a queued job in a cancelled run as waiting until the last job ended', () => {
    uiStore.setState({ nowMs: Date.parse('2026-04-18T10:00:00Z') })
    const queued = { ...deploy, createdAt: '2026-04-17T10:00:00Z' }
    const dialog = openDialog({ status: 'Completed', conclusion: 'Cancelled' }, [build, queued])
    expect(dialog.querySelector('#job-6')?.textContent).toBe('Queueddeploywaited 1:05')
  })

  it("keeps a run's only job open when a second job arrives", () => {
    openDialog({}, [build])
    act(() => runStore.getState().loadSnapshot([createMockRun({ id: 1n })], [build, deploy]))
    expect(jobButton('build').getAttribute('aria-expanded')).toBe('true')
  })

  it('shows a job without steps as plain text instead of a button', () => {
    openDialog({}, [deploy])
    expect(screen.queryByRole('button', { name: /deploy/ })).toBeNull()
  })

  it.each([
    ['a failed job', { ...build, conclusion: 'Failure' }, [deploy]],
    ['a job that timed out', { ...build, conclusion: 'TimedOut' }, [deploy]],
    ['the only job', build, []],
  ] as const)('starts with %s open, and lets the user close it', (_, job, others) => {
    openDialog({}, [job, ...others])
    expect(jobButton('build').getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(jobButton('build'))
    expect(jobButton('build').getAttribute('aria-expanded')).toBe('false')
  })
})
