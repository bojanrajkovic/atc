import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { connectionStore, indicatorState } from './connection'

describe('ConnectionStore', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    connectionStore.setState(connectionStore.getInitialState(), true)
    vi.useRealTimers()
  })

  describe('Staleness detection', () => {
    it('should not be stale when disconnected even with old lastEventAt', () => {
      const now = Date.now()
      vi.setSystemTime(now)

      connectionStore.setState({ status: 'disconnected' })
      connectionStore.setState({ lastEventAt: now - 40_000 }) // 40 seconds ago

      // Advance time to trigger tick interval
      vi.advanceTimersByTime(5_000)

      // isStale should be false because status is not 'connected'
      expect(indicatorState(connectionStore.getState(), Date.now())).not.toBe('stale')
    })

    it('should not be stale when connected but no event received yet', () => {
      const now = Date.now()
      vi.setSystemTime(now)

      connectionStore.setState({ status: 'connected' })
      connectionStore.setState({ lastEventAt: null })

      // Advance time to trigger tick interval
      vi.advanceTimersByTime(5_000)

      // isStale should be false because lastEventAt is null
      expect(indicatorState(connectionStore.getState(), Date.now())).not.toBe('stale')
    })

    it('should not be stale when connected and event is recent', () => {
      const now = Date.now()
      vi.setSystemTime(now)

      connectionStore.setState({ status: 'connected' })
      connectionStore.setState({ lastEventAt: now - 10_000 }) // 10 seconds ago

      // Advance time to trigger tick interval
      vi.advanceTimersByTime(5_000)

      // isStale should be false because only 10 seconds have passed
      expect(indicatorState(connectionStore.getState(), Date.now())).not.toBe('stale')
    })

    it('should be stale when connected and >30 seconds without event', () => {
      const now = Date.now()
      vi.setSystemTime(now)

      connectionStore.setState({ status: 'connected' })
      connectionStore.setState({ lastEventAt: now - 31_000 }) // 31 seconds ago

      // Advance time to trigger tick interval (forces re-evaluation)
      vi.advanceTimersByTime(5_000)

      // isStale should be true because >30 seconds have passed
      expect(indicatorState(connectionStore.getState(), Date.now())).toBe('stale')
    })

    it('should become not stale when recordEvent is called', () => {
      const now = Date.now()
      vi.setSystemTime(now)

      connectionStore.setState({ status: 'connected' })
      connectionStore.setState({ lastEventAt: now - 31_000 }) // 31 seconds ago

      // Verify it's stale
      vi.advanceTimersByTime(5_000)
      expect(indicatorState(connectionStore.getState(), Date.now())).toBe('stale')

      // Record a new event at current time
      connectionStore.getState().recordEvent()

      // Immediately check (before next tick), isStale should reflect new time
      expect(indicatorState(connectionStore.getState(), Date.now())).not.toBe('stale')
    })

    it('should transition from not stale to stale as time passes', () => {
      const now = Date.now()
      vi.setSystemTime(now)

      connectionStore.setState({ status: 'connected' })
      connectionStore.getState().recordEvent()

      // Advance time to trigger tick interval (5s)
      vi.advanceTimersByTime(5_000)
      expect(indicatorState(connectionStore.getState(), Date.now())).not.toBe('stale')

      // Advance more time to just before stale threshold (25 seconds total)
      vi.advanceTimersByTime(20_000)
      expect(indicatorState(connectionStore.getState(), Date.now())).not.toBe('stale')

      // Advance past threshold (31 seconds total from event)
      vi.advanceTimersByTime(6_000)
      expect(indicatorState(connectionStore.getState(), Date.now())).toBe('stale')
    })

    it('should only be stale when all three conditions are met', () => {
      const now = Date.now()
      vi.setSystemTime(now)

      // Test: connected=true, lastEventAt≠null, >30s elapsed
      connectionStore.setState({ status: 'connected' })
      connectionStore.setState({ lastEventAt: now - 31_000 })

      vi.advanceTimersByTime(5_000)
      expect(indicatorState(connectionStore.getState(), Date.now())).toBe('stale')

      // Change status to reconnecting (not connected)
      connectionStore.setState({ status: 'reconnecting' })
      vi.advanceTimersByTime(5_000)
      expect(indicatorState(connectionStore.getState(), Date.now())).not.toBe('stale')

      // Back to connected
      connectionStore.setState({ status: 'connected' })
      vi.advanceTimersByTime(5_000)
      expect(indicatorState(connectionStore.getState(), Date.now())).toBe('stale')

      // Set lastEventAt to null
      connectionStore.setState({ lastEventAt: null })
      vi.advanceTimersByTime(5_000)
      expect(indicatorState(connectionStore.getState(), Date.now())).not.toBe('stale')

      // Set lastEventAt to recent time (within last 30s)
      connectionStore.setState({ lastEventAt: Date.now() })
      vi.advanceTimersByTime(5_000)
      expect(indicatorState(connectionStore.getState(), Date.now())).not.toBe('stale')
    })

    it('should correctly distinguish between 30s and 31s elapsed', () => {
      const baseTime = 1000
      vi.setSystemTime(baseTime)

      connectionStore.setState({ status: 'connected' })
      connectionStore.setState({ lastEventAt: baseTime - 30_000 }) // Event at baseTime - 30000

      // Don't advance time yet - check at exact 30 seconds
      expect(indicatorState(connectionStore.getState(), Date.now())).not.toBe('stale')

      // Now move time forward to make it 31 seconds
      vi.advanceTimersByTime(1)
      expect(indicatorState(connectionStore.getState(), Date.now())).toBe('stale')
    })

    it('should handle reconnectAttempt field independently of staleness', () => {
      const now = Date.now()
      vi.setSystemTime(now)

      connectionStore.setState({ status: 'connected' })
      connectionStore.setState({ lastEventAt: now - 31_000 })
      connectionStore.setState({ reconnectAttempt: 5 })

      vi.advanceTimersByTime(5_000)

      expect(indicatorState(connectionStore.getState(), Date.now())).toBe('stale')
      expect(connectionStore.getState().reconnectAttempt).toBe(5) // Not affected by stale calculation
    })
  })

  // Additional behavior tests
  describe('recordEvent behavior', () => {
    it('should update lastEventAt to current time', () => {
      const time1 = 1000
      vi.setSystemTime(time1)

      connectionStore.getState().recordEvent()
      expect(connectionStore.getState().lastEventAt).toBe(time1)

      vi.setSystemTime(time1 + 5000)
      connectionStore.getState().recordEvent()
      expect(connectionStore.getState().lastEventAt).toBe(time1 + 5000)
    })
  })

  describe('requestReconnect behavior', () => {
    it('should initialize reconnectRequested at 0', () => {
      expect(connectionStore.getState().reconnectRequested).toBe(0)
    })

    it('should increment reconnectRequested when requestReconnect is called', () => {
      const initial = connectionStore.getState().reconnectRequested
      connectionStore.getState().requestReconnect()
      expect(connectionStore.getState().reconnectRequested).toBe(initial + 1)
    })

    it('should maintain monotonic counter across multiple calls', () => {
      const initial = connectionStore.getState().reconnectRequested
      connectionStore.getState().requestReconnect()
      expect(connectionStore.getState().reconnectRequested).toBe(initial + 1)
      connectionStore.getState().requestReconnect()
      expect(connectionStore.getState().reconnectRequested).toBe(initial + 2)
      connectionStore.getState().requestReconnect()
      expect(connectionStore.getState().reconnectRequested).toBe(initial + 3)
    })
  })

  describe('enterUnauthenticated / retry', () => {
    afterEach(() => {
      connectionStore.setState({ status: 'disconnected' })
      connectionStore.setState({ authReason: null })
    })

    it('enterUnauthenticated sets status and reason', () => {
      connectionStore.getState().enterUnauthenticated('auth_required')
      expect(connectionStore.getState().status).toBe('unauthenticated')
      expect(connectionStore.getState().authReason).toBe('auth_required')
    })

    it('retry clears the reason and signals a reconnect', () => {
      connectionStore.getState().enterUnauthenticated('stale_authorization')
      const initial = connectionStore.getState().reconnectRequested

      connectionStore.getState().retry()

      expect(connectionStore.getState().authReason).toBe(null)
      expect(connectionStore.getState().reconnectRequested).toBe(initial + 1)
    })
  })

  describe('observeServerVersion — session-reference handshake (issue #47)', () => {
    beforeEach(() => {
      // Reset issue #47 fields between tests.
      connectionStore.setState({ serverVersionReference: null })
      connectionStore.setState({ serverVersionMismatch: null })
      connectionStore.setState({ serverReloadAt: null })
    })

    it('first observation in a session sets `serverVersionReference` and does not arm the banner', () => {
      vi.setSystemTime(1_000_000)
      connectionStore.getState().observeServerVersion('v1.0.0')

      expect(connectionStore.getState().serverVersionReference).toBe('v1.0.0')
      expect(connectionStore.getState().serverVersionMismatch).toBeNull()
      expect(connectionStore.getState().serverReloadAt).toBeNull()
    })

    it('observing the reference version a second time is a no-op (reconnect to same backend)', () => {
      vi.setSystemTime(1_000_000)
      connectionStore.getState().observeServerVersion('v1.0.0')
      vi.advanceTimersByTime(10_000)
      connectionStore.getState().observeServerVersion('v1.0.0')

      expect(connectionStore.getState().serverVersionReference).toBe('v1.0.0')
      expect(connectionStore.getState().serverVersionMismatch).toBeNull()
      expect(connectionStore.getState().serverReloadAt).toBeNull()
    })

    it('a different version arms `serverReloadAt ≈ now + 30_000`', () => {
      const t = 1_000_000
      vi.setSystemTime(t)
      connectionStore.getState().observeServerVersion('v1.0.0')
      connectionStore.getState().observeServerVersion('v1.1.0')

      expect(connectionStore.getState().serverVersionReference).toBe('v1.0.0')
      expect(connectionStore.getState().serverVersionMismatch).toBe('v1.1.0')
      expect(connectionStore.getState().serverReloadAt).toBe(t + 30_000)
    })

    it('observing the SAME mismatched version twice does not rearm the countdown', () => {
      const t = 1_000_000
      vi.setSystemTime(t)
      connectionStore.getState().observeServerVersion('v1.0.0')
      connectionStore.getState().observeServerVersion('v1.1.0')
      const firstDeadline = connectionStore.getState().serverReloadAt

      vi.advanceTimersByTime(5_000)
      connectionStore.getState().observeServerVersion('v1.1.0')
      expect(connectionStore.getState().serverReloadAt).toBe(firstDeadline)
    })

    it('observing a NEW mismatched version updates `serverVersionMismatch` and resets `serverReloadAt`', () => {
      vi.setSystemTime(1_000_000)
      connectionStore.getState().observeServerVersion('v1.0.0')
      connectionStore.getState().observeServerVersion('v1.1.0')
      const firstDeadline = connectionStore.getState().serverReloadAt

      vi.advanceTimersByTime(5_000)
      connectionStore.getState().observeServerVersion('v1.2.0')

      expect(connectionStore.getState().serverVersionMismatch).toBe('v1.2.0')
      expect(connectionStore.getState().serverReloadAt).not.toBe(firstDeadline)
      expect(connectionStore.getState().serverReloadAt).toBe(Date.now() + 30_000)
    })

    it('reconnecting to the reference version after a mismatch keeps the countdown armed', () => {
      vi.setSystemTime(1_000_000)
      connectionStore.getState().observeServerVersion('v1.0.0')
      connectionStore.getState().observeServerVersion('v1.1.0')
      const deadlineBefore = connectionStore.getState().serverReloadAt

      // Brief reconnect to the reference pod during a rolling deploy.
      connectionStore.getState().observeServerVersion('v1.0.0')

      expect(connectionStore.getState().serverVersionMismatch).toBe('v1.1.0')
      expect(connectionStore.getState().serverReloadAt).toBe(deadlineBefore)
    })
  })

  describe('markGoingAway — GoingAway envelope (issue #47)', () => {
    beforeEach(() => {
      connectionStore.setState({ serverGoingAway: false })
      connectionStore.setState({ goingAwayReason: null })
    })

    it('sets `serverGoingAway` and `goingAwayReason`', () => {
      connectionStore.getState().markGoingAway('server shutdown')
      expect(connectionStore.getState().serverGoingAway).toBe(true)
      expect(connectionStore.getState().goingAwayReason).toBe('server shutdown')
    })
  })

  describe('refreshNow — auto-reload (issue #47)', () => {
    it('invokes window.location.reload', () => {
      const reload = vi.fn()
      const originalLocation = window.location
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: { ...originalLocation, reload },
      })
      try {
        connectionStore.getState().refreshNow()
        expect(reload).toHaveBeenCalledOnce()
      } finally {
        Object.defineProperty(window, 'location', {
          configurable: true,
          value: originalLocation,
        })
      }
    })
  })

  describe('markConfigReloadError — admin alert banner (issue #203)', () => {
    beforeEach(() => {
      connectionStore.getState().dismissConfigReloadError()
    })

    afterEach(() => {
      connectionStore.getState().dismissConfigReloadError()
    })

    it('sets configReloadError to the reason string', () => {
      connectionStore.getState().markConfigReloadError('missing key X')
      expect(connectionStore.getState().configReloadError).toBe('missing key X')
    })

    it('replaces the visible reason on a second call (single-slot, last-wins)', () => {
      connectionStore.getState().markConfigReloadError('first reason')
      expect(connectionStore.getState().configReloadError).toBe('first reason')
      connectionStore.getState().markConfigReloadError('second reason')
      expect(connectionStore.getState().configReloadError).toBe('second reason')
    })

    it('auto-dismisses 60 seconds after markConfigReloadError', () => {
      vi.setSystemTime(1_000_000)
      connectionStore.getState().markConfigReloadError('boom')
      expect(connectionStore.getState().configReloadError).toBe('boom')

      // Advance just before the boundary — still visible.
      vi.advanceTimersByTime(59_999)
      expect(connectionStore.getState().configReloadError).toBe('boom')

      // Cross the 60s boundary — cleared.
      vi.advanceTimersByTime(1)
      expect(connectionStore.getState().configReloadError).toBeNull()
    })

    it('a second markConfigReloadError mid-display restarts the 60s timer', () => {
      vi.setSystemTime(1_000_000)
      connectionStore.getState().markConfigReloadError('first')

      // 30 seconds in, a fresh error arrives.
      vi.advanceTimersByTime(30_000)
      connectionStore.getState().markConfigReloadError('second')
      expect(connectionStore.getState().configReloadError).toBe('second')

      // 30 seconds after the second mark — still visible (would have
      // expired at the 60s mark from the first call if the timer hadn't
      // reset).
      vi.advanceTimersByTime(30_000)
      expect(connectionStore.getState().configReloadError).toBe('second')

      // 30 more seconds — total 60s after the second mark — cleared.
      vi.advanceTimersByTime(30_000)
      expect(connectionStore.getState().configReloadError).toBeNull()
    })

    it('dismissConfigReloadError clears state and any pending timer', () => {
      vi.setSystemTime(1_000_000)
      connectionStore.getState().markConfigReloadError('boom')
      expect(connectionStore.getState().configReloadError).toBe('boom')

      connectionStore.getState().dismissConfigReloadError()
      expect(connectionStore.getState().configReloadError).toBeNull()

      // Even after advancing past 60s, no spurious clear from a still-armed
      // timeout fires (no-op on already-null state, but the regression we
      // guard is "timer cleared so it can't trip in the future and reset
      // a subsequent error").
      vi.advanceTimersByTime(60_000)
      expect(connectionStore.getState().configReloadError).toBeNull()

      // Confirm: after dismiss, a fresh markConfigReloadError + advance
      // still behaves correctly.
      connectionStore.getState().markConfigReloadError('fresh')
      expect(connectionStore.getState().configReloadError).toBe('fresh')
      vi.advanceTimersByTime(60_000)
      expect(connectionStore.getState().configReloadError).toBeNull()
    })
  })
})
