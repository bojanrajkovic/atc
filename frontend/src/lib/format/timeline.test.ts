import { describe, expect, it } from 'vitest'
import { createMockJob } from '@/lib/test-utils/factories'
import type { Job } from '@/lib/types/generated/Job'
import { computeTimeline } from './timeline'

const at = (seconds: number) => new Date(Date.UTC(2026, 3, 17, 10, 0, seconds)).toISOString()
const now = (seconds: number) => Date.parse(at(seconds))

/** Creates a job that is waiting when `started` is null, and running when `completed` is null. */
const job = (id: bigint, created: number, started: number | null, completed: number | null) =>
  createMockJob({
    id,
    status: started === null ? 'Queued' : completed === null ? 'InProgress' : 'Completed',
    createdAt: at(created),
    // GitHub sets a waiting job's start time to its creation time.
    startedAt: at(started ?? created),
    completedAt: completed === null ? null : at(completed),
  })

const layOut = (status: 'InProgress' | 'Completed', jobs: Job[], nowMs: number) =>
  computeTimeline({ status }, jobs, nowMs).map(({ job, waiting, waitedMs, running }) => ({
    id: job.id,
    waiting: [waiting.left, waiting.width],
    waitedMs,
    running: running && [running.left, running.width],
  }))

describe('computeTimeline', () => {
  it('lays out finished, running, and waiting jobs up to now, oldest first', () => {
    const jobs = [job(3n, 50, null, null), job(2n, 40, 60, null), job(1n, 0, 10, 40)]
    expect(layOut('InProgress', jobs, now(100))).toEqual([
      { id: 1n, waiting: [0, 10], waitedMs: 10_000, running: [10, 30] },
      { id: 2n, waiting: [40, 20], waitedMs: 20_000, running: [60, 40] },
      { id: 3n, waiting: [50, 50], waitedMs: 50_000, running: null },
    ])
  })

  it('ends when the last job ended for a completed run', () => {
    // GitHub sends no event for a queued job when its run is cancelled, so job 2 never ends.
    const jobs = [job(1n, 0, 10, 50), job(2n, 25, null, null)]
    expect(layOut('Completed', jobs, now(9_999))).toEqual([
      { id: 1n, waiting: [0, 20], waitedMs: 10_000, running: [20, 80] },
      { id: 2n, waiting: [50, 50], waitedMs: 25_000, running: null },
    ])
  })

  it('gives no width to a skipped job that ended before it started', () => {
    const jobs = [job(1n, 0, 0, 100), job(2n, 50, 51, 50)]
    expect(layOut('Completed', jobs, now(100))[1]).toEqual({
      id: 2n,
      waiting: [50, 1],
      waitedMs: 1_000,
      running: [51, 0],
    })
  })

  it("covers every job when the browser's clock is behind", () => {
    expect(layOut('InProgress', [job(1n, 0, 10, null)], now(-60))).toEqual([
      { id: 1n, waiting: [0, 100], waitedMs: 10_000, running: [100, 0] },
    ])
  })

  it('handles a run with no jobs, and one whose only job just arrived', () => {
    expect(layOut('InProgress', [], now(0))).toEqual([])
    expect(layOut('InProgress', [job(1n, 0, null, null)], now(0))[0]?.waiting).toEqual([0, 0])
  })
})
