import { beforeEach, describe, expect, it } from 'vitest'
import { eventDispatcher } from '@/lib/dispatcher'
import { runnerPools } from '@/lib/stores/runners'
import { runStore } from '@/lib/stores/runs'
import { createMockJobEventFor, createMockRunner } from '@/lib/test-utils/factories'

describe('runner pools from dispatched events', () => {
  beforeEach(() => {
    eventDispatcher.clear()
    runStore.getState().clear()
  })

  it('Queued job creates pool with queued=1, running=0', () => {
    eventDispatcher.dispatch(
      createMockJobEventFor(1n, 10n, {
        type: 'Queued',
        data: { labels: ['ubuntu-latest'], steps: [] },
      }),
    )
    eventDispatcher.flush()

    expect(runnerPools(runStore.getState())).toHaveLength(1)
    const pool = runnerPools(runStore.getState())[0]!
    expect(pool.labels).toEqual(['ubuntu-latest'])
    expect(pool.queued).toBe(1)
    expect(pool.running).toBe(0)
    // Without an operator declaration for this label set, the pool is
    // Undeclared — runner group ids never participate in classification.
    expect(pool.total).toEqual({ kind: 'Undeclared' })
  })

  it('InProgress job with groupName populated produces running=1', () => {
    const runner = createMockRunner({ groupName: 'Default' })

    // First: Queued
    eventDispatcher.dispatch(
      createMockJobEventFor(1n, 10n, {
        type: 'Queued',
        data: { labels: ['ubuntu-latest'], steps: [] },
      }),
    )
    eventDispatcher.flush()

    // Then: InProgress with runner
    eventDispatcher.dispatch(
      createMockJobEventFor(1n, 10n, {
        type: 'InProgress',
        data: { runner, labels: ['ubuntu-latest'], steps: [] },
      }),
    )
    eventDispatcher.flush()

    expect(runnerPools(runStore.getState())).toHaveLength(1)
    const pool = runnerPools(runStore.getState())[0]!
    expect(pool.queued).toBe(0)
    expect(pool.running).toBe(1)
    expect(pool.groupName).toBe('Default')
    // Group-id observation does not drive total — only operator declarations do.
    expect(pool.total).toEqual({ kind: 'Undeclared' })
  })

  it('Completed job removes pool', () => {
    const runner = createMockRunner({ groupName: 'Default' })

    eventDispatcher.dispatch(
      createMockJobEventFor(1n, 10n, {
        type: 'Queued',
        data: { labels: ['ubuntu-latest'], steps: [] },
      }),
    )
    eventDispatcher.flush()

    eventDispatcher.dispatch(
      createMockJobEventFor(1n, 10n, {
        type: 'Completed',
        data: { conclusion: 'Success', runner, labels: ['ubuntu-latest'], steps: [] },
      }),
    )
    eventDispatcher.flush()

    expect(runnerPools(runStore.getState())).toHaveLength(0)
  })

  it('Duplicate Job event dispatch produces idempotent pools (deep-equal across two dispatches)', () => {
    const event = createMockJobEventFor(1n, 10n, {
      type: 'Queued',
      data: { labels: ['ubuntu-latest'], steps: [] },
    })

    eventDispatcher.dispatch(event)
    eventDispatcher.flush()
    const poolsAfterFirst = JSON.stringify(runnerPools(runStore.getState()))

    eventDispatcher.dispatch(event)
    eventDispatcher.flush()
    const poolsAfterSecond = JSON.stringify(runnerPools(runStore.getState()))

    expect(poolsAfterFirst).toBe(poolsAfterSecond)
    expect(runnerPools(runStore.getState())[0]?.queued).toBe(1)
  })

  it('LabelSet parity: labels ["a","a","b"] and ["a","b"] key to the same pool', () => {
    // Job 1: labels with duplicate
    eventDispatcher.dispatch(
      createMockJobEventFor(1n, 10n, {
        type: 'Queued',
        data: { labels: ['a', 'a', 'b'], steps: [] },
      }),
    )
    eventDispatcher.flush()

    // Job 2: same labels without duplicate — should merge into same pool
    eventDispatcher.dispatch(
      createMockJobEventFor(2n, 10n, { type: 'Queued', data: { labels: ['a', 'b'], steps: [] } }),
    )
    eventDispatcher.flush()

    // Both jobs should be in the same pool (dedup makes ['a','a','b'] === ['a','b'])
    expect(runnerPools(runStore.getState())).toHaveLength(1)
    expect(runnerPools(runStore.getState())[0]?.queued).toBe(2)
    expect(runnerPools(runStore.getState())[0]?.labels).toEqual(['a', 'b'])
  })
})
