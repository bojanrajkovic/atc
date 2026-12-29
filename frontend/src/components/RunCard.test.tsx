import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { runStore } from '@/lib/stores/runs'
import { uiStore } from '@/lib/stores/ui'
import { createMockJob, createMockRun, createMockRunner } from '@/lib/test-utils/factories'
import { resetStores } from '@/lib/test-utils/store'
import type { Job } from '@/lib/types/generated/Job'
import type { WorkflowRun } from '@/lib/types/generated/WorkflowRun'
import { RunCard } from './RunCard'

afterEach(resetStores)

function renderCard(overrides: Partial<WorkflowRun> = {}, jobs: Job[] = []) {
  const run = createMockRun(overrides)
  runStore.getState().loadSnapshot([run], jobs)
  const { container } = render(<RunCard run={run} isTabStop />)
  const card = container.querySelector<HTMLElement>('.run-card')
  if (card === null) throw new Error('no card')
  return card
}

describe('RunCard', () => {
  it.each([
    [{ status: 'Queued' }, 'var(--queued)'],
    [{ status: 'InProgress' }, 'var(--running)'],
    [{ status: 'Completed', conclusion: 'Success' }, 'var(--success)'],
    [{ status: 'Completed', conclusion: 'Failure' }, 'var(--failed)'],
    [{ status: 'Completed', conclusion: 'Cancelled' }, 'var(--cancelled)'],
    [{ status: 'Completed', conclusion: 'TimedOut' }, 'var(--timed-out)'],
    [{ status: 'Completed', conclusion: 'ActionRequired' }, 'var(--action-required)'],
    [{ status: 'Completed', conclusion: 'StartupFailure' }, 'var(--failed)'],
    [{ status: 'Completed', conclusion: 'Stale' }, 'var(--neutral)'],
    [{ status: 'Completed', conclusion: 'Neutral' }, 'var(--neutral)'],
    [{ status: 'Completed', conclusion: 'Skipped' }, 'var(--neutral)'],
    [{ status: 'Completed', conclusion: null }, 'var(--cancelled)'],
  ] as const)('colors %o with %s', (run, color) => {
    const card = renderCard(run)
    expect(card.style.getPropertyValue('--status-color')).toBe(color)
    expect(card.dataset.status).toBe(run.status)
  })

  it("includes the run's title, status, and branch in the accessible name", () => {
    renderCard({ displayTitle: 'Fix login', repo: 'web', branch: 'fix/login' })
    expect(screen.getByRole('button', { name: 'Fix login, Queued, web·fix/login' })).toBeTruthy()
  })

  it('leaves out a missing branch and its separator', () => {
    const card = renderCard({ displayTitle: 'Fix login', repo: 'web', branch: null })
    expect(screen.getByRole('button', { name: 'Fix login, Queued, web' })).toBeTruthy()
    expect(card.querySelector('.run-card-meta')?.textContent).toBe('web')
  })

  it('shows job progress and the runner', () => {
    const runner = createMockRunner({ name: 'runner-a' })
    const card = renderCard({ id: 7n, status: 'InProgress' }, [
      createMockJob({ id: 1n, runId: 7n, status: 'Completed', runner }),
      createMockJob({ id: 2n, runId: 7n, status: 'Queued' }),
    ])
    expect(screen.getByText('Jobs 1 of 2')).toBeTruthy()
    expect(card.querySelector('.run-card-runner')?.textContent).toBe('⊞ runner-a')
  })

  it('hides the runner line until a runner picks up a job', () => {
    expect(renderCard().querySelector('.run-card-runner')).toBeNull()
  })

  it('counts up while the run is in progress', () => {
    const start = Date.parse('2026-04-17T10:00:00Z')
    uiStore.setState({ nowMs: start + 120_000 })
    const card = renderCard({ status: 'InProgress', runStartedAt: '2026-04-17T10:00:00Z' })
    const duration = card.querySelector('.run-card-duration')
    expect(duration?.textContent).toBe('2:00')

    act(() => uiStore.setState({ nowMs: start + 121_000 }))
    expect(duration?.textContent).toBe('2:01')
  })

  it('opens the detail panel on click', () => {
    renderCard({ id: 42n })
    fireEvent.click(screen.getByRole('button'))
    expect(uiStore.getState().selectedRunId).toBe(42n)
  })
})
