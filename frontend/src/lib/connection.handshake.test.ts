import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { MockWebSocket, setupConnectionTestServer } from '@/lib/__tests__/connection-test-helpers'
import { ConnectionManager } from '@/lib/connection'
import { connectionStore } from '@/lib/stores/connection'
import { runStore } from '@/lib/stores/runs'

function resetVersionFields(): void {
  connectionStore.setState({ serverVersionReference: null })
  connectionStore.setState({ serverVersionMismatch: null })
  connectionStore.setState({ serverReloadAt: null })
  connectionStore.setState({ serverGoingAway: false })
  connectionStore.setState({ goingAwayReason: null })
}

/**
 * Pre-snapshot handshake routing (issue #47).
 *
 * ServerHello and GoingAway frames can arrive on the WS BEFORE the snapshot
 * fetch completes — ServerHello is in fact GUARANTEED to be the first frame
 * on every connection. The pre-snapshot switch in `connection.ts` must route
 * both variants to the right place, and must NOT buffer them into
 * `preConnectBuffer` (which is committed-events-only, seq-keyed).
 */
describe('ConnectionManager — pre-snapshot ServerHello / GoingAway routing (issue #47)', () => {
  const baseUrl = 'http://localhost:3000'
  const server = setupConnectionTestServer()

  beforeAll(() => {
    server.listen()
    Object.defineProperty(globalThis, 'WebSocket', {
      value: MockWebSocket,
      writable: true,
      configurable: true,
    })
  })

  beforeEach(() => {
    MockWebSocket.clearAll()
    resetVersionFields()
  })

  afterEach(() => {
    server.resetHandlers()
    runStore.getState().clear()
    connectionStore.setState({ status: 'disconnected' })
    connectionStore.setState({ reconnectAttempt: 0 })
    connectionStore.setState({ lastEventAt: null })
    resetVersionFields()
    MockWebSocket.clearAll()
  })

  afterAll(() => {
    server.close()
  })

  it('ServerHello received pre-snapshot sets connectionStore.getState().serverVersionReference', async () => {
    const manager = new ConnectionManager(baseUrl)

    // Start the connect cycle but DON'T await — we want to inject a frame
    // between onopen (microtask) and the snapshot fetch completing.
    const connectPromise = manager.connect()

    // Let onopen fire.
    await new Promise((resolve) => setTimeout(resolve, 10))

    // Push a ServerHello as the first frame.
    const ws = MockWebSocket.getLastInstance()
    expect(ws, 'expected a MockWebSocket instance').toBeTruthy()
    ws!.receiveMessage(JSON.stringify({ kind: 'ServerHello', version: 'v1.0.0' }))

    // Let the snapshot path complete.
    await connectPromise

    expect(connectionStore.getState().serverVersionReference).toBe('v1.0.0')
    expect(connectionStore.getState().serverVersionMismatch).toBeNull()
    expect(connectionStore.getState().serverReloadAt).toBeNull()

    manager.destroy()
  })

  it('GoingAway received pre-snapshot sets connectionStore.getState().serverGoingAway', async () => {
    const manager = new ConnectionManager(baseUrl)
    const connectPromise = manager.connect()

    await new Promise((resolve) => setTimeout(resolve, 10))

    const ws = MockWebSocket.getLastInstance()
    expect(ws, 'expected a MockWebSocket instance').toBeTruthy()
    ws!.receiveMessage(JSON.stringify({ kind: 'GoingAway', reason: 'server shutdown' }))

    await connectPromise

    expect(connectionStore.getState().serverGoingAway).toBe(true)
    expect(connectionStore.getState().goingAwayReason).toBe('server shutdown')

    manager.destroy()
  })

  it('ServerHello does NOT refresh `lastEventAt` — staleness must reflect real activity, not handshake', async () => {
    const manager = new ConnectionManager(baseUrl)

    // Pre-seed lastEventAt as if it were from a stale prior session — say
    // 90s ago. After connect, the indicator should still consider the
    // dashboard stale because no real event has arrived yet, only the
    // handshake ServerHello.
    const staleTimestamp = Date.now() - 90_000
    connectionStore.setState({ lastEventAt: staleTimestamp })

    const connectPromise = manager.connect()
    await new Promise((resolve) => setTimeout(resolve, 10))

    const ws = MockWebSocket.getLastInstance()
    expect(ws, 'expected a MockWebSocket instance').toBeTruthy()
    ws!.receiveMessage(JSON.stringify({ kind: 'ServerHello', version: 'v1.0.0' }))

    await connectPromise

    // ServerHello arrived but lastEventAt must NOT have moved forward —
    // otherwise a quiet dashboard would un-stale on every redeploy
    // reconnect, despite no actual run/config traffic.
    expect(connectionStore.getState().lastEventAt).toBe(staleTimestamp)

    manager.destroy()
  })

  it('GoingAway does NOT refresh `lastEventAt` either — it is lifecycle metadata', async () => {
    const manager = new ConnectionManager(baseUrl)
    const staleTimestamp = Date.now() - 90_000
    connectionStore.setState({ lastEventAt: staleTimestamp })

    const connectPromise = manager.connect()
    await new Promise((resolve) => setTimeout(resolve, 10))

    const ws = MockWebSocket.getLastInstance()
    expect(ws, 'expected a MockWebSocket instance').toBeTruthy()
    // Skip the ServerHello path and deliver GoingAway directly to isolate
    // the staleness assertion.
    ws!.receiveMessage(JSON.stringify({ kind: 'GoingAway', reason: 'server shutdown' }))

    await connectPromise

    expect(connectionStore.getState().lastEventAt).toBe(staleTimestamp)

    manager.destroy()
  })

  it('connectionStore.serverGoingAway resets to false on the next successful connected transition', async () => {
    // Pre-set the going-away flag as if from a prior connection cycle.
    connectionStore.setState({ serverGoingAway: true })
    connectionStore.setState({ goingAwayReason: 'server shutdown' })

    const manager = new ConnectionManager(baseUrl)
    await manager.connect()

    expect(connectionStore.getState().status).toBe('connected')
    expect(connectionStore.getState().serverGoingAway).toBe(false)
    expect(connectionStore.getState().goingAwayReason).toBeNull()

    manager.destroy()
  })
})
