import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { connectionStore } from '@/lib/stores/connection'
import { uiStore } from '@/lib/stores/ui'
import { resetStores } from '@/lib/test-utils/store'
import { ConnectionIndicator } from './ConnectionIndicator'

afterEach(resetStores)

const NOW = 1_000_000

describe('ConnectionIndicator', () => {
  it.each([
    [{ status: 'connected', lastEventAt: NOW - 1_000 }, 'Connected'],
    [{ status: 'connected', lastEventAt: NOW - 45_000 }, 'No events for 45s'],
    [{ status: 'connecting' }, 'Connecting...'],
    [{ status: 'reconnecting', reconnectAttempt: 3 }, 'Reconnecting (attempt 3)...'],
    [
      { status: 'reconnecting', reconnectAttempt: 1, serverGoingAway: true },
      'Server restarting — reconnecting…',
    ],
  ] as const)('describes %o', (state, label) => {
    uiStore.setState({ nowMs: NOW })
    connectionStore.setState(state)
    render(<ConnectionIndicator />)
    expect(screen.getByRole('status').getAttribute('aria-label')).toBe(label)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('becomes stale as the clock moves', () => {
    uiStore.setState({ nowMs: NOW })
    connectionStore.setState({ status: 'connected', lastEventAt: NOW })
    render(<ConnectionIndicator />)
    act(() => uiStore.setState({ nowMs: NOW + 31_000 }))
    expect(screen.getByRole('status', { name: 'No events for 31s' })).toBeTruthy()
  })

  it('is a button that reconnects while disconnected', () => {
    render(<ConnectionIndicator />)
    fireEvent.click(screen.getByRole('button', { name: 'Disconnected — click to reconnect' }))
    expect(connectionStore.getState().reconnectRequested).toBe(1)
  })
})
