import { render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { poolKey } from '@/lib/filters/pool'
import { runStore } from '@/lib/stores/runs'
import { uiStore } from '@/lib/stores/ui'
import { createMockJob } from '@/lib/test-utils/factories'
import { resetStores } from '@/lib/test-utils/store'
import type { RunnerPoolCapacity } from '@/lib/types/generated/RunnerPoolCapacity'
import { RunnerBar } from './RunnerBar'

afterEach(resetStores)

/** Loads two running jobs and one queued job on `linux`. */
function loadLinuxPool(capacities: RunnerPoolCapacity[] = []) {
  const jobs = (['InProgress', 'InProgress', 'Queued'] as const).map((status, index) =>
    createMockJob({ id: BigInt(index), status, labels: ['linux'] }),
  )
  runStore.getState().loadSnapshot([], jobs, capacities)
}

const pool = () => within(screen.getByRole('group', { name: 'linux runner pool' }))

describe('RunnerBar', () => {
  it('shows a message when no runners are active', () => {
    render(<RunnerBar />)
    expect(screen.getByText('No active runners')).toBeTruthy()
  })

  it('shows a bar and a count for a pool with a declared capacity', () => {
    loadLinuxPool([{ labels: ['linux'], capacity: 4 }])
    render(<RunnerBar />)
    expect(pool().getByRole('meter')).toBeTruthy()
    expect(pool().getByText('2').textContent).toBe('2/4')
    expect(pool().getByText('+1 queued')).toBeTruthy()
  })

  it('shows "no limit" for a pool declared without a limit', () => {
    loadLinuxPool([{ labels: ['linux'], capacity: null }])
    render(<RunnerBar />)
    expect(pool().queryByRole('meter')).toBeNull()
    expect(pool().getByText('2')).toBeTruthy()
    expect(pool().getByText('running, no limit')).toBeTruthy()
  })

  it('shows only the count for an undeclared pool', () => {
    loadLinuxPool()
    render(<RunnerBar />)
    expect(pool().queryByRole('meter')).toBeNull()
    expect(pool().getByText('2')).toBeTruthy()
    expect(pool().getByText('running')).toBeTruthy()
  })

  it('counts the waiting jobs in every pool and shows the longest wait', () => {
    const waiting = (id: bigint, label: string, createdAt: string) =>
      createMockJob({ id, status: 'Queued', labels: [label], createdAt })
    runStore
      .getState()
      .loadSnapshot(
        [],
        [
          waiting(1n, 'linux', '2026-04-17T10:01:00Z'),
          waiting(2n, 'windows', '2026-04-17T10:00:00Z'),
        ],
      )
    uiStore.setState({ nowMs: Date.parse('2026-04-17T10:02:05Z') })
    render(<RunnerBar />)
    const card = screen.getByRole('group', { name: 'Waiting for a runner' })
    expect(within(card).getByText('2')).toBeTruthy()
    expect(within(card).getByText('longest 2:05')).toBeTruthy()
  })

  it("hides the queued badge when the pool's queue is empty", () => {
    runStore
      .getState()
      .loadSnapshot([], [createMockJob({ status: 'InProgress', labels: ['linux'] })])
    render(<RunnerBar />)
    expect(pool().queryByText(/queued/)).toBeNull()
  })

  it('highlights only the pool in the active filter', () => {
    runStore
      .getState()
      .loadSnapshot(
        [],
        [
          createMockJob({ id: 1n, labels: ['linux'] }),
          createMockJob({ id: 2n, labels: ['windows'] }),
        ],
      )
    uiStore.setState({ activePoolFilter: poolKey(['windows']) })
    render(<RunnerBar />)
    const isActive = (name: string) =>
      screen.getByTestId(`runner-pool-${name}`).classList.contains('is-active-filter')
    expect(isActive('windows')).toBe(true)
    expect(isActive('linux')).toBe(false)
  })
})
