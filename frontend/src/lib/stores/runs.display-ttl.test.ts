import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockRun } from '@/lib/test-utils/factories'
import { applyRunEvent, columns } from '@/lib/test-utils/store'
import { runStore } from './runs'
import { uiStore } from './ui'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime('2026-04-17T10:00:00Z')
  uiStore.setState({ nowMs: Date.now() })
  runStore.getState().clear()
})

afterEach(() => {
  runStore.getState().clear()
  vi.useRealTimers()
})

/** Advances the clock without sending an event. */
function advance(minutes: number) {
  uiStore.setState({ nowMs: uiStore.getState().nowMs + minutes * 60_000 })
}

describe('RunStore — display-TTL filter', () => {
  it('keeps a completed run visible while its age is under the TTL', () => {
    const completed = createMockRun({
      id: 100n,
      status: 'Completed',
      conclusion: 'Success',
      // 30 minutes ago, well within the 1h TTL.
      completedAt: new Date(uiStore.getState().nowMs - 30 * 60 * 1000).toISOString(),
      updatedAt: '2026-04-17T09:30:00Z',
    })
    runStore.getState().loadSnapshot([completed], [], [], 3600)
    expect(columns().completed.map((r) => r.id)).toEqual([100n])
  })

  it('reactively hides a completed run when nowMs advances past the TTL', () => {
    const completed = createMockRun({
      id: 101n,
      status: 'Completed',
      conclusion: 'Success',
      // 30 minutes ago.
      completedAt: new Date(uiStore.getState().nowMs - 30 * 60 * 1000).toISOString(),
      updatedAt: '2026-04-17T09:30:00Z',
    })
    runStore.getState().loadSnapshot([completed], [], [], 3600)
    expect(columns().completed.length).toBe(1)

    advance(45) // The run is now 75 minutes old.
    expect(columns().completed.length).toBe(0)
  })

  it('displayTtlSeconds=0 disables filtering entirely', () => {
    const ancient = createMockRun({
      id: 102n,
      status: 'Completed',
      conclusion: 'Success',
      // 99 hours ago — would be filtered under any positive TTL.
      completedAt: new Date(uiStore.getState().nowMs - 99 * 60 * 60 * 1000).toISOString(),
      updatedAt: '2026-04-13T07:00:00Z',
    })
    runStore.getState().loadSnapshot([ancient], [], [], 0)
    expect(columns().completed.map((r) => r.id)).toEqual([102n])
  })

  it('keeps a completed row with null completedAt visible (mixed-version snapshot)', () => {
    // A completed row from a pre-feature replica may arrive with
    // completedAt: null (or undefined if the field is missing entirely).
    // Both shapes must keep the row visible — the predicate treats either
    // as "no cutoff applies yet".
    const nullCompletedAt = createMockRun({
      id: 103n,
      status: 'Completed',
      conclusion: 'Success',
      updatedAt: '2026-04-13T07:00:00Z',
    })
    runStore.getState().loadSnapshot([nullCompletedAt], [], [], 3600)
    expect(columns().completed.map((r) => r.id)).toEqual([103n])
  })

  it('does not filter queued or in-progress runs by age', () => {
    // Active runs must remain visible regardless of when they were created.
    const queued = createMockRun({
      id: 200n,
      status: 'Queued',
      // Older than the TTL but not Completed — must stay.
      createdAt: new Date(uiStore.getState().nowMs - 5 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date(uiStore.getState().nowMs - 5 * 60 * 60 * 1000).toISOString(),
    })
    const inProgress = createMockRun({
      id: 201n,
      status: 'InProgress',
      createdAt: new Date(uiStore.getState().nowMs - 4 * 60 * 60 * 1000).toISOString(),
      runStartedAt: new Date(uiStore.getState().nowMs - 4 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date(uiStore.getState().nowMs - 4 * 60 * 60 * 1000).toISOString(),
    })
    runStore.getState().loadSnapshot([queued, inProgress], [], [], 3600)
    expect(columns().queued.map((r) => r.id)).toContain(200n)
    expect(columns().inProgress.map((r) => r.id)).toContain(201n)

    // Advance way past the TTL — active rows still present.
    advance(120)
    expect(columns().queued.map((r) => r.id)).toContain(200n)
    expect(columns().inProgress.map((r) => r.id)).toContain(201n)
  })

  it('frontend predicate agrees with the server predicate on borderline cases', () => {
    // Three (now, completed_at, ttl) tuples — the same triples that the
    // server-side cutoff comparison evaluates. Predicate-parity check:
    // a row at exactly the boundary stays visible (>=), one millisecond
    // past drops, one millisecond before stays.
    const ttlSec = 3600

    const boundary = createMockRun({
      id: 400n,
      status: 'Completed',
      conclusion: 'Success',
      // Exactly at the cutoff: completedAt + ttl === now.
      completedAt: new Date(uiStore.getState().nowMs - ttlSec * 1000).toISOString(),
      updatedAt: '2026-04-17T09:00:00Z',
    })
    const justExpired = createMockRun({
      id: 401n,
      status: 'Completed',
      conclusion: 'Success',
      // 1ms older than the boundary — must drop.
      completedAt: new Date(uiStore.getState().nowMs - ttlSec * 1000 - 1).toISOString(),
      updatedAt: '2026-04-17T09:00:00Z',
    })
    const justVisible = createMockRun({
      id: 402n,
      status: 'Completed',
      conclusion: 'Success',
      // 1ms newer than the boundary — must stay.
      completedAt: new Date(uiStore.getState().nowMs - ttlSec * 1000 + 1).toISOString(),
      updatedAt: '2026-04-17T09:00:00Z',
    })

    runStore.getState().loadSnapshot([boundary, justExpired, justVisible], [], [], ttlSec)
    const visible = columns().completed.map((r) => r.id)
    expect(visible).not.toContain(401n)
    expect(visible).toContain(402n)
    // The server SQL uses `completed_at >= cutoff`, so the boundary row stays.
    expect(visible).toContain(400n)
  })
})

describe('RunStore.loadSnapshot — displayTtlSeconds wiring', () => {
  it('stores the displayTtlSeconds parameter from loadSnapshot', () => {
    runStore.getState().loadSnapshot([createMockRun()], [], [], 7200)
    expect(runStore.getState().displayTtlSeconds).toBe(7200)
  })

  it('defaults displayTtlSeconds to 0 when the parameter is omitted', () => {
    runStore.getState().loadSnapshot([createMockRun()], [])
    expect(runStore.getState().displayTtlSeconds).toBe(0)
  })

  it('clear() resets displayTtlSeconds to 0', () => {
    runStore.getState().loadSnapshot([createMockRun()], [], [], 3600)
    expect(runStore.getState().displayTtlSeconds).toBe(3600)
    runStore.getState().clear()
    expect(runStore.getState().displayTtlSeconds).toBe(0)
  })
})

describe('RunStore.applyRunEvent — completedAt carry-through (WS path)', () => {
  it('carries envelope.completedAt into the stored run on a WS Completed event', () => {
    const runId = 500n
    const completedAt = new Date(uiStore.getState().nowMs).toISOString()

    applyRunEvent({
      runId,
      org: 'o',
      repo: 'r',
      workflowName: 'CI',
      workflowPath: '.github/workflows/ci.yml',
      branch: 'main',
      headSha: 'sha',
      commitMessage: 'msg',
      triggerEvent: 'push',
      displayTitle: 'Run',
      htmlUrl: 'http://x',
      createdAt: '2026-04-17T09:00:00Z',
      runStartedAt: '2026-04-17T09:00:01Z',
      updatedAt: completedAt,
      completedAt,
      runAttempt: 1,
      action: { type: 'Completed', data: { conclusion: 'Success' } },
    })

    expect(runStore.getState().runs.get(runId)?.completedAt).toBe(completedAt)
  })

  it('preserves existing completedAt when a later event arrives without it', () => {
    const runId = 501n
    const firstCompletedAt = new Date(uiStore.getState().nowMs).toISOString()

    // First: Completed with timestamp.
    applyRunEvent({
      runId,
      org: 'o',
      repo: 'r',
      workflowName: 'CI',
      workflowPath: '.github/workflows/ci.yml',
      branch: 'main',
      headSha: 'sha',
      commitMessage: 'msg',
      triggerEvent: 'push',
      displayTitle: 'Run',
      htmlUrl: 'http://x',
      createdAt: '2026-04-17T09:00:00Z',
      runStartedAt: '2026-04-17T09:00:01Z',
      updatedAt: firstCompletedAt,
      completedAt: firstCompletedAt,
      runAttempt: 1,
      action: { type: 'Completed', data: { conclusion: 'Success' } },
    })
    expect(runStore.getState().runs.get(runId)?.completedAt).toBe(firstCompletedAt)

    // Second: idempotent replay omitting completedAt — existing must survive.
    applyRunEvent({
      runId,
      org: 'o',
      repo: 'r',
      workflowName: 'CI',
      workflowPath: '.github/workflows/ci.yml',
      branch: 'main',
      headSha: 'sha',
      commitMessage: 'msg',
      triggerEvent: 'push',
      displayTitle: 'Run',
      htmlUrl: 'http://x',
      createdAt: '2026-04-17T09:00:00Z',
      runStartedAt: '2026-04-17T09:00:01Z',
      updatedAt: '2026-04-17T10:05:00Z',
      runAttempt: 1,
      action: { type: 'Completed', data: { conclusion: 'Success' } },
    })
    expect(runStore.getState().runs.get(runId)?.completedAt).toBe(firstCompletedAt)
  })

  it('lets a WS-completed run age out reactively without a snapshot refresh', () => {
    const runId = 502n
    const completedAt = new Date(uiStore.getState().nowMs - 30 * 60 * 1000).toISOString()

    // Seed an active run.
    applyRunEvent({
      runId,
      org: 'o',
      repo: 'r',
      workflowName: 'CI',
      workflowPath: '.github/workflows/ci.yml',
      branch: 'main',
      headSha: 'sha',
      commitMessage: 'msg',
      triggerEvent: 'push',
      displayTitle: 'Run',
      htmlUrl: 'http://x',
      createdAt: '2026-04-17T09:00:00Z',
      runStartedAt: '2026-04-17T09:00:01Z',
      updatedAt: '2026-04-17T09:00:01Z',
      runAttempt: 1,
      action: { type: 'InProgress' },
    })

    // Arm the filter and complete via WS.
    runStore.setState({ displayTtlSeconds: 3600 })
    applyRunEvent({
      runId,
      org: 'o',
      repo: 'r',
      workflowName: 'CI',
      workflowPath: '.github/workflows/ci.yml',
      branch: 'main',
      headSha: 'sha',
      commitMessage: 'msg',
      triggerEvent: 'push',
      displayTitle: 'Run',
      htmlUrl: 'http://x',
      createdAt: '2026-04-17T09:00:00Z',
      runStartedAt: '2026-04-17T09:00:01Z',
      updatedAt: completedAt,
      completedAt,
      runAttempt: 1,
      action: { type: 'Completed', data: { conclusion: 'Success' } },
    })

    expect(columns().completed.map((r) => r.id)).toContain(runId)

    advance(45)
    expect(columns().completed.map((r) => r.id)).not.toContain(runId)
  })
})
