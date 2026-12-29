import { beforeEach, describe, expect, it, vi } from 'vitest'
import { eventDispatcher } from '@/lib/dispatcher'
import { runStore } from '@/lib/stores/runs'
import {
  createMockJobCommittedEvent,
  createMockRunCommittedEvent,
} from '@/lib/test-utils/factories'
import type { CommittedEvent } from '@/lib/types/generated/CommittedEvent'

describe('EventDispatcher', () => {
  beforeEach(() => {
    // Reset stores before each test
    runStore.getState().clear()
  })

  describe('Basic event dispatching', () => {
    it('dispatches a Run event to the store', () => {
      const committedEvent = createMockRunCommittedEvent(1n)

      eventDispatcher.dispatch(committedEvent)
      eventDispatcher.flush()

      // Verify the run appeared in the store
      expect(runStore.getState().runs.has(1n)).toBe(true)
      const run = runStore.getState().runs.get(1n)
      expect(run?.status).toBe('Queued')
    })

    it('dispatches a Job event to the store', () => {
      // First create a run for the job to belong to
      eventDispatcher.dispatch(createMockRunCommittedEvent(1n))
      eventDispatcher.flush()

      // Now dispatch a job event
      const jobCommittedEvent = createMockJobCommittedEvent(2n, { jobId: 100n })

      eventDispatcher.dispatch(jobCommittedEvent)
      eventDispatcher.flush()

      // Verify the job appeared in the store
      const jobs = runStore.getState().jobsByRun.get(1n)
      expect(jobs).toBeDefined()
      if (!jobs) return
      expect(jobs.length).toBe(1)
      expect(jobs[0]?.id).toBe(100n)
      expect(jobs[0]?.status).toBe('Queued')
    })
  })

  describe('Event batching via RAF', () => {
    it('batches multiple events dispatched rapidly into a single flush', () => {
      const applyEventsSpy = vi.spyOn(runStore.getState(), 'applyEvents')

      // Dispatch 3 events rapidly without flushing between
      const event1 = createMockRunCommittedEvent(1n, { runId: 1n })
      const event2 = createMockRunCommittedEvent(2n, { runId: 2n })
      const event3 = createMockRunCommittedEvent(3n, { runId: 3n })

      eventDispatcher.dispatch(event1)
      eventDispatcher.dispatch(event2)
      eventDispatcher.dispatch(event3)

      // Before flush, applyRunEvent should not have been called yet
      // (RAF hasn't fired in our test)
      expect(applyEventsSpy).not.toHaveBeenCalled()

      // Now flush
      eventDispatcher.flush()

      expect(applyEventsSpy).toHaveBeenCalledOnce()
      expect(runStore.getState().runs.size).toBe(3)
      expect(runStore.getState().runs.has(1n)).toBe(true)
      expect(runStore.getState().runs.has(2n)).toBe(true)
      expect(runStore.getState().runs.has(3n)).toBe(true)

      applyEventsSpy.mockRestore()
    })
  })

  describe('setOnFlush post-flush callback hook', () => {
    beforeEach(() => {
      // Always reset the callback so previous tests don't leak callbacks
      eventDispatcher.setOnFlush(null)
      runStore.getState().clear()
    })

    const makeRunCommittedEvent = (id: bigint): CommittedEvent =>
      createMockRunCommittedEvent(id, { runId: id })

    it('callback is invoked with flushed events after flush()', () => {
      const cb = vi.fn()
      eventDispatcher.setOnFlush(cb)

      const e1 = makeRunCommittedEvent(1n)
      const e2 = makeRunCommittedEvent(2n)
      eventDispatcher.dispatch(e1)
      eventDispatcher.dispatch(e2)
      eventDispatcher.flush()

      expect(cb).toHaveBeenCalledOnce()
      expect(cb).toHaveBeenCalledWith([e1, e2])
    })

    it('callback is NOT invoked when no events were queued (empty flush)', () => {
      const cb = vi.fn()
      eventDispatcher.setOnFlush(cb)

      // Flush with nothing in the buffer
      eventDispatcher.flush()

      expect(cb).not.toHaveBeenCalled()
    })

    it('callback receives only events from the current flush, not cumulative', () => {
      const cb = vi.fn()
      eventDispatcher.setOnFlush(cb)

      const e1 = makeRunCommittedEvent(1n)
      eventDispatcher.dispatch(e1)
      eventDispatcher.flush()

      const e2 = makeRunCommittedEvent(2n)
      eventDispatcher.dispatch(e2)
      eventDispatcher.flush()

      expect(cb).toHaveBeenCalledTimes(2)
      expect(cb).toHaveBeenNthCalledWith(1, [e1])
      expect(cb).toHaveBeenNthCalledWith(2, [e2])
    })

    it('dispatch(); flush() produces exactly one non-empty callback (no phantom RAF callback)', () => {
      const cb = vi.fn()
      eventDispatcher.setOnFlush(cb)

      // dispatch() would schedule a RAF, flush() should cancel it
      const e1 = makeRunCommittedEvent(1n)
      eventDispatcher.dispatch(e1)
      eventDispatcher.flush()

      // At this point, if flush() didn't cancel the RAF, a real RAF callback
      // would fire and produce a phantom empty call. Since we're in jsdom/no
      // actual RAF, this verifies the mechanism is correct by checking callback
      // count and ensuring no extra empty calls happen.
      expect(cb).toHaveBeenCalledOnce()
      expect(cb).toHaveBeenCalledWith([e1])
    })

    it('setOnFlush(null) detaches the callback', () => {
      const cb = vi.fn()
      eventDispatcher.setOnFlush(cb)
      eventDispatcher.setOnFlush(null)

      eventDispatcher.dispatch(makeRunCommittedEvent(1n))
      eventDispatcher.flush()

      expect(cb).not.toHaveBeenCalled()
    })

    it('calling setOnFlush twice replaces the prior callback (idempotent replacement)', () => {
      const cb1 = vi.fn()
      const cb2 = vi.fn()

      eventDispatcher.setOnFlush(cb1)
      eventDispatcher.setOnFlush(cb2)

      eventDispatcher.dispatch(makeRunCommittedEvent(1n))
      eventDispatcher.flush()

      expect(cb1).not.toHaveBeenCalled()
      expect(cb2).toHaveBeenCalledOnce()
    })

    it('no invocation when setOnFlush was never set', () => {
      // Don't set any callback — should not throw and nothing should fail
      eventDispatcher.dispatch(makeRunCommittedEvent(1n))
      expect(() => eventDispatcher.flush()).not.toThrow()
    })
  })

  describe('bufferLength getter', () => {
    beforeEach(() => {
      eventDispatcher.setOnFlush(null)
      runStore.getState().clear()
    })

    it('returns 0 when buffer is empty', () => {
      expect(eventDispatcher.bufferLength).toBe(0)
    })

    it('returns the number of queued events before flush', () => {
      const e1 = createMockRunCommittedEvent(1n, { runId: 1n })
      const e2 = { ...e1, seq: 2n }

      eventDispatcher.dispatch(e1)
      expect(eventDispatcher.bufferLength).toBe(1)

      eventDispatcher.dispatch(e2)
      expect(eventDispatcher.bufferLength).toBe(2)

      eventDispatcher.flush()
      expect(eventDispatcher.bufferLength).toBe(0)
    })
  })

  describe('unknown event type tolerance (wire-skew resilience)', () => {
    // Helper factories
    const makeRunCommittedEvent = (id: bigint): CommittedEvent =>
      createMockRunCommittedEvent(id, { runId: id })

    const makeUnknownCommittedEvent = (seq: bigint, unknownType: string): CommittedEvent =>
      ({ seq, event: { type: unknownType } }) as unknown as CommittedEvent

    beforeEach(() => {
      eventDispatcher.setOnFlush(null)
      runStore.getState().clear()
    })

    it('skips unknown event types without aborting the batch, warns once per type, and deduplicates across batches', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      try {
        // --- Batch 1: [valid Run A, unknown "future_unknown_type", valid Run B] ---
        const runA = makeRunCommittedEvent(10n)
        const unknown1 = makeUnknownCommittedEvent(11n, 'future_unknown_type')
        const runB = makeRunCommittedEvent(12n)

        eventDispatcher.dispatch(runA)
        eventDispatcher.dispatch(unknown1)
        eventDispatcher.dispatch(runB)
        eventDispatcher.flush()

        // Both valid events must have been applied
        expect(runStore.getState().runs.has(10n)).toBe(true)
        expect(runStore.getState().runs.has(12n)).toBe(true)

        // console.warn called exactly once, mentioning the unknown type
        expect(warnSpy).toHaveBeenCalledOnce()
        expect(warnSpy.mock.calls[0]![0]).toContain('future_unknown_type')

        warnSpy.mockClear()

        // --- Batch 2: same unknown type again — warn must NOT fire again (dedupe) ---
        const unknown2 = makeUnknownCommittedEvent(20n, 'future_unknown_type')
        eventDispatcher.dispatch(unknown2)
        eventDispatcher.flush()

        expect(warnSpy).not.toHaveBeenCalled()

        // --- Batch 3: different unknown type — warn IS fired once for the new type ---
        const unknown3 = makeUnknownCommittedEvent(30n, 'another_future_type')
        eventDispatcher.dispatch(unknown3)
        eventDispatcher.flush()

        expect(warnSpy).toHaveBeenCalledOnce()
        expect(warnSpy.mock.calls[0]![0]).toContain('another_future_type')
      } finally {
        warnSpy.mockRestore()
      }
    })
  })

  describe('Outer WireFrame kind switch', () => {
    beforeEach(() => {
      eventDispatcher.setOnFlush(null)
      runStore.getState().clear()
    })

    it('Committed frame routes to runStore via the RAF-batched path', () => {
      eventDispatcher.dispatch({
        kind: 'Committed',
        ...createMockRunCommittedEvent(7n, { runId: 7n }),
      })
      eventDispatcher.flush()
      expect(runStore.getState().runs.has(7n)).toBe(true)
    })

    it('ConfigUpdate frame replaces runnerPoolCapacities immediately, bypassing RAF', () => {
      // No flush() needed — config frames are out-of-band.
      eventDispatcher.dispatch({
        kind: 'ConfigUpdate',
        runnerPoolCapacities: [
          {
            labels: ['linux', 'self-hosted'],
            capacity: 11,
          },
        ],
      })
      expect(runStore.getState().runnerPoolCapacities).toHaveLength(1)
      expect(runStore.getState().runnerPoolCapacities[0]?.capacity).toBe(11)
    })

    it('ConfigReloadError frame routes to markConfigReloadError (no console.warn)', async () => {
      const { connectionStore } = await import('@/lib/stores/connection')
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const markSpy = vi.spyOn(connectionStore.getState(), 'markConfigReloadError')
      try {
        eventDispatcher.dispatch({
          kind: 'ConfigReloadError',
          reason: 'capacity must be >= 1',
        })
        expect(markSpy).toHaveBeenCalledOnce()
        expect(markSpy).toHaveBeenCalledWith('capacity must be >= 1')
        // Regression guard: the dispatcher must no longer fire console.warn
        // for ConfigReloadError. The banner replaces that surface.
        expect(warnSpy).not.toHaveBeenCalled()
      } finally {
        markSpy.mockRestore()
        warnSpy.mockRestore()
        connectionStore.getState().dismissConfigReloadError()
      }
    })

    it('ConfigUpdate arriving while the banner is visible does NOT clear configReloadError (AC6)', async () => {
      const { connectionStore } = await import('@/lib/stores/connection')
      try {
        connectionStore.getState().markConfigReloadError('x')
        expect(connectionStore.getState().configReloadError).toBe('x')

        eventDispatcher.dispatch({
          kind: 'ConfigUpdate',
          runnerPoolCapacities: [{ labels: ['l'], capacity: 1 }],
        })

        // ConfigUpdate updates runStore.getState().runnerPoolCapacities but must
        // leave the banner state alone.
        expect(connectionStore.getState().configReloadError).toBe('x')
        expect(runStore.getState().runnerPoolCapacities).toHaveLength(1)
      } finally {
        connectionStore.getState().dismissConfigReloadError()
      }
    })
  })

  describe('Protocol-version handshake frames (issue #47)', () => {
    beforeEach(async () => {
      eventDispatcher.setOnFlush(null)
      runStore.getState().clear()
      const { connectionStore } = await import('@/lib/stores/connection')
      connectionStore.setState({ serverVersionReference: null })
      connectionStore.setState({ serverVersionMismatch: null })
      connectionStore.setState({ serverReloadAt: null })
      connectionStore.setState({ serverGoingAway: false })
      connectionStore.setState({ goingAwayReason: null })
    })

    it('ServerHello frame routes to observeServerVersion', async () => {
      const { connectionStore } = await import('@/lib/stores/connection')
      const observeSpy = vi.spyOn(connectionStore.getState(), 'observeServerVersion')
      try {
        eventDispatcher.dispatch({
          kind: 'ServerHello',
          version: 'v1.2.3-abc',
          // biome-ignore lint/suspicious/noExplicitAny: pre-types-regen, the generated WireFrame doesn't yet carry this variant
        } as any)
        expect(observeSpy).toHaveBeenCalledOnce()
        expect(observeSpy).toHaveBeenCalledWith('v1.2.3-abc')
      } finally {
        observeSpy.mockRestore()
      }
    })

    it('ServerHello bypasses RAF batching (applies immediately, no flush() needed)', async () => {
      const { connectionStore } = await import('@/lib/stores/connection')
      eventDispatcher.dispatch({
        kind: 'ServerHello',
        version: 'v1.0.0',
        // biome-ignore lint/suspicious/noExplicitAny: pre-types-regen
      } as any)
      // No flush() call — should already be applied
      expect(connectionStore.getState().serverVersionReference).toBe('v1.0.0')
    })

    it('GoingAway frame routes to markGoingAway', async () => {
      const { connectionStore } = await import('@/lib/stores/connection')
      const markSpy = vi.spyOn(connectionStore.getState(), 'markGoingAway')
      try {
        eventDispatcher.dispatch({
          kind: 'GoingAway',
          reason: 'server shutdown',
          // biome-ignore lint/suspicious/noExplicitAny: pre-types-regen
        } as any)
        expect(markSpy).toHaveBeenCalledOnce()
        expect(markSpy).toHaveBeenCalledWith('server shutdown')
      } finally {
        markSpy.mockRestore()
      }
    })

    it('GoingAway bypasses RAF batching (applies immediately)', async () => {
      const { connectionStore } = await import('@/lib/stores/connection')
      eventDispatcher.dispatch({
        kind: 'GoingAway',
        reason: 'server shutdown',
        // biome-ignore lint/suspicious/noExplicitAny: pre-types-regen
      } as any)
      expect(connectionStore.getState().serverGoingAway).toBe(true)
      expect(connectionStore.getState().goingAwayReason).toBe('server shutdown')
    })
  })
})
