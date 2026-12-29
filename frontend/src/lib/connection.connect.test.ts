import { HttpResponse, http } from 'msw'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  MockWebSocket,
  setupConnectionTestServer,
  snapshotToJSON,
} from '@/lib/__tests__/connection-test-helpers'
import { ConnectionManager } from '@/lib/connection'
import { connectionStore } from '@/lib/stores/connection'
import { runStore } from '@/lib/stores/runs'
import type { StateSnapshot } from '@/lib/types/generated/StateSnapshot'

describe('ConnectionManager', () => {
  const baseUrl = 'http://localhost:3000'
  const server = setupConnectionTestServer()

  beforeAll(() => {
    server.listen()
    // Replace WebSocket constructor with our mock
    Object.defineProperty(globalThis, 'WebSocket', {
      value: MockWebSocket,
      writable: true,
      configurable: true,
    })
  })

  beforeEach(() => {
    MockWebSocket.clearAll()
  })

  afterEach(() => {
    server.resetHandlers()
    // Clear stores between tests
    runStore.getState().clear()
    connectionStore.setState({ status: 'disconnected' })
    connectionStore.setState({ reconnectAttempt: 0 })
    connectionStore.setState({ lastEventAt: null })
    MockWebSocket.clearAll()
  })

  afterAll(() => {
    server.close()
  })

  describe('Success — Connect sequence', () => {
    it('opens WebSocket, fetches state snapshot, loads stores, and transitions to connected', async () => {
      const manager = new ConnectionManager(baseUrl)

      // Connect and wait for completion
      await manager.connect()

      // Verify status transitioned to connected
      expect(connectionStore.getState().status).toBe('connected')

      // Verify reconnectAttempt was reset to 0
      expect(connectionStore.getState().reconnectAttempt).toBe(0)

      manager.destroy()
    })

    it('loads snapshot data into stores', async () => {
      // Create a custom snapshot with data
      const snapshotWithData: StateSnapshot = {
        lastSeq: 10n,
        runs: [
          {
            id: 1n,
            org: 'org',
            repo: 'repo',
            workflowName: 'test',
            workflowPath: '.github/workflows/test.yml',
            branch: 'main',
            headSha: 'abc123',
            commitMessage: 'test commit',
            event: 'push',
            displayTitle: 'Test run',
            htmlUrl: 'https://github.com/org/repo/actions/runs/1',
            createdAt: new Date().toISOString(),
            runStartedAt: null,
            updatedAt: new Date().toISOString(),
            status: 'Queued',
            conclusion: null,
            runAttempt: 1,
          },
        ],
        jobs: [],
        runnerPoolCapacities: [],
        displayTtlSeconds: 0,
      }

      server.use(
        http.get('http://localhost:*/v1/state', () => {
          return HttpResponse.json(snapshotToJSON(snapshotWithData))
        }),
      )

      const manager = new ConnectionManager(baseUrl)
      await manager.connect()

      // Verify snapshot was loaded into stores
      expect(runStore.getState().runs.has(1n)).toBe(true)

      manager.destroy()
    })
  })
})
