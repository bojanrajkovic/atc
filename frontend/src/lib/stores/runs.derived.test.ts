import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createMockRunEvent } from '@/lib/test-utils/factories'
import { applyJobEvent, applyRunEvent, columns, statsOf } from '@/lib/test-utils/store'
import type { RunnerInfo } from '@/lib/types/generated/RunnerInfo'
import { currentJobsByRun, type JobStats, runStore } from './runs'

describe('RunStore', () => {
  beforeEach(() => {
    runStore.getState().clear()
  })

  afterEach(() => {
    runStore.getState().clear()
  })

  describe('Derived column filters', () => {
    it('should filter queuedRuns correctly', () => {
      const queued1 = 20n
      const queued2 = 21n
      const inProgress = 22n

      // Add queued runs
      applyRunEvent(
        createMockRunEvent({
          runId: queued1,
          displayTitle: 'Run 1',
          action: { type: 'Requested' },
        }),
      )

      applyRunEvent(
        createMockRunEvent({
          runId: queued2,
          displayTitle: 'Run 2',
          action: { type: 'Requested' },
        }),
      )

      // Add in-progress run
      applyRunEvent(
        createMockRunEvent({
          runId: inProgress,
          displayTitle: 'Run 3',
          action: { type: 'Requested' },
        }),
      )

      applyRunEvent(
        createMockRunEvent({
          runId: inProgress,
          displayTitle: 'Run 3',
          runStartedAt: '2025-01-01T00:00:05Z',
          updatedAt: '2025-01-01T00:00:05Z',
          action: { type: 'InProgress' },
        }),
      )

      expect(columns().queued.length).toBe(2)
      expect(columns().queued.map((r) => r.id)).toContain(queued1)
      expect(columns().queued.map((r) => r.id)).toContain(queued2)
    })

    it('should filter inProgressRuns correctly', () => {
      const inProgress1 = 30n
      const inProgress2 = 31n
      const queued = 32n

      applyRunEvent(
        createMockRunEvent({
          runId: inProgress1,
          runStartedAt: '2025-01-01T00:00:05Z',
          updatedAt: '2025-01-01T00:00:05Z',
          action: { type: 'InProgress' },
        }),
      )

      applyRunEvent(
        createMockRunEvent({
          runId: inProgress2,
          runStartedAt: '2025-01-01T00:00:10Z',
          updatedAt: '2025-01-01T00:00:10Z',
          action: { type: 'InProgress' },
        }),
      )

      applyRunEvent(
        createMockRunEvent({
          runId: queued,
          runStartedAt: null,
          action: { type: 'Requested' },
        }),
      )

      expect(columns().inProgress.length).toBe(2)
      expect(columns().inProgress.map((r) => r.id)).toContain(inProgress1)
      expect(columns().inProgress.map((r) => r.id)).toContain(inProgress2)
      expect(columns().inProgress.map((r) => r.id)).not.toContain(queued)
    })

    it('should filter completedRuns correctly', () => {
      const completed1 = 40n
      const completed2 = 41n
      const inProgress = 42n

      applyRunEvent(
        createMockRunEvent({
          runId: completed1,
          runStartedAt: '2025-01-01T00:00:05Z',
          updatedAt: '2025-01-01T00:00:15Z',
          action: { type: 'Completed', data: { conclusion: 'Success' } },
        }),
      )

      applyRunEvent(
        createMockRunEvent({
          runId: completed2,
          runStartedAt: '2025-01-01T00:00:05Z',
          updatedAt: '2025-01-01T00:00:20Z',
          action: { type: 'Completed', data: { conclusion: 'Failure' } },
        }),
      )

      applyRunEvent(
        createMockRunEvent({
          runId: inProgress,
          runStartedAt: '2025-01-01T00:00:05Z',
          updatedAt: '2025-01-01T00:00:10Z',
          action: { type: 'InProgress' },
        }),
      )

      expect(columns().completed.length).toBe(2)
      expect(columns().completed.map((r) => r.id)).toContain(completed1)
      expect(columns().completed.map((r) => r.id)).toContain(completed2)
      expect(columns().completed.map((r) => r.id)).not.toContain(inProgress)
    })
  })

  describe('Sort strategies', () => {
    it('queuedRuns sorted ascending by createdAt', () => {
      const runId1 = 100n
      const runId2 = 101n

      applyRunEvent(
        createMockRunEvent({
          runId: runId1,
          displayTitle: 'Later run',
          createdAt: '2026-04-16T10:00:00Z',
          updatedAt: '2026-04-16T10:00:00Z',
          action: { type: 'Requested' },
        }),
      )

      applyRunEvent(
        createMockRunEvent({
          runId: runId2,
          displayTitle: 'Earlier run',
          createdAt: '2026-04-16T09:00:00Z',
          updatedAt: '2026-04-16T09:00:00Z',
          action: { type: 'Requested' },
        }),
      )

      expect(columns().queued[0]?.id).toBe(runId2) // Earlier first
      expect(columns().queued[1]?.id).toBe(runId1) // Later second
    })

    it('inProgressRuns sorted descending by runStartedAt', () => {
      const runId1 = 110n
      const runId2 = 111n

      applyRunEvent(
        createMockRunEvent({
          runId: runId1,
          displayTitle: 'Earlier start',
          createdAt: '2026-04-16T09:00:00Z',
          runStartedAt: '2026-04-16T09:00:05Z',
          updatedAt: '2026-04-16T09:00:05Z',
          action: { type: 'InProgress' },
        }),
      )

      applyRunEvent(
        createMockRunEvent({
          runId: runId2,
          displayTitle: 'Later start',
          createdAt: '2026-04-16T09:00:00Z',
          runStartedAt: '2026-04-16T10:00:05Z',
          updatedAt: '2026-04-16T10:00:05Z',
          action: { type: 'InProgress' },
        }),
      )

      expect(columns().inProgress[0]?.id).toBe(runId2) // Later start first
      expect(columns().inProgress[1]?.id).toBe(runId1) // Earlier start second
    })

    it('inProgressRuns with null runStartedAt falls back to createdAt', () => {
      const runIdNull = 120n
      const runIdWithStart = 121n

      // Run with null runStartedAt (uses createdAt for sort)
      applyRunEvent(
        createMockRunEvent({
          runId: runIdNull,
          displayTitle: 'No start time',
          createdAt: '2026-04-16T10:00:00Z',
          runStartedAt: null,
          updatedAt: '2026-04-16T10:00:00Z',
          action: { type: 'Requested' },
        }),
      )

      // Transition to InProgress without runStartedAt (stays null)
      applyRunEvent(
        createMockRunEvent({
          runId: runIdNull,
          displayTitle: 'No start time',
          createdAt: '2026-04-16T10:00:00Z',
          runStartedAt: null,
          updatedAt: '2026-04-16T10:00:00Z',
          action: { type: 'InProgress' },
        }),
      )

      // Run with runStartedAt set
      applyRunEvent(
        createMockRunEvent({
          runId: runIdWithStart,
          displayTitle: 'With start time',
          createdAt: '2026-04-16T09:00:00Z',
          runStartedAt: '2026-04-16T09:00:05Z',
          updatedAt: '2026-04-16T09:00:05Z',
          action: { type: 'InProgress' },
        }),
      )

      expect(columns().inProgress.length).toBe(2)
      // The null-fallback run (createdAt '2026-04-16T10:00:00Z') is later in time
      // than the started run ('2026-04-16T09:00:05Z'), so under descending sort it comes first
      expect(columns().inProgress[0]?.id).toBe(runIdNull) // null-fallback run (createdAt 10:00)
      expect(columns().inProgress[1]?.id).toBe(runIdWithStart) // started run (runStartedAt 09:00:05)
    })

    it('completedRuns sorted descending by updatedAt', () => {
      const runId1 = 130n
      const runId2 = 131n

      applyRunEvent(
        createMockRunEvent({
          runId: runId1,
          displayTitle: 'Earlier update',
          createdAt: '2026-04-16T09:00:00Z',
          runStartedAt: '2026-04-16T09:00:05Z',
          updatedAt: '2026-04-16T09:00:15Z',
          action: { type: 'Completed', data: { conclusion: 'Success' } },
        }),
      )

      applyRunEvent(
        createMockRunEvent({
          runId: runId2,
          displayTitle: 'Later update',
          createdAt: '2026-04-16T09:00:00Z',
          runStartedAt: '2026-04-16T09:00:05Z',
          updatedAt: '2026-04-16T09:00:20Z',
          action: { type: 'Completed', data: { conclusion: 'Success' } },
        }),
      )

      expect(columns().completed[0]?.id).toBe(runId2) // Later update first
      expect(columns().completed[1]?.id).toBe(runId1) // Earlier update second
    })

    it('queuedRuns tie-breaker uses ascending id', () => {
      const runId1 = 3n
      const runId2 = 1n
      const runId3 = 2n

      // All have the same createdAt - ordering should be determined by id (ascending)
      applyRunEvent(
        createMockRunEvent({
          runId: runId1,
          displayTitle: 'Run 3',
          createdAt: '2026-04-16T09:00:00Z',
          updatedAt: '2026-04-16T09:00:00Z',
          action: { type: 'Requested' },
        }),
      )

      applyRunEvent(
        createMockRunEvent({
          runId: runId2,
          displayTitle: 'Run 1',
          createdAt: '2026-04-16T09:00:00Z',
          updatedAt: '2026-04-16T09:00:00Z',
          action: { type: 'Requested' },
        }),
      )

      applyRunEvent(
        createMockRunEvent({
          runId: runId3,
          displayTitle: 'Run 2',
          createdAt: '2026-04-16T09:00:00Z',
          updatedAt: '2026-04-16T09:00:00Z',
          action: { type: 'Requested' },
        }),
      )

      expect(columns().queued[0]?.id).toBe(runId2) // 1n
      expect(columns().queued[1]?.id).toBe(runId3) // 2n
      expect(columns().queued[2]?.id).toBe(runId1) // 3n
    })

    it('inProgressRuns tie-breaker uses descending id', () => {
      const runId1 = 3n
      const runId2 = 1n
      const runId3 = 2n

      // All have the same runStartedAt - ordering should be determined by id (descending)
      applyRunEvent(
        createMockRunEvent({
          runId: runId1,
          displayTitle: 'Run 3',
          createdAt: '2026-04-16T09:00:00Z',
          runStartedAt: '2026-04-16T09:00:05Z',
          updatedAt: '2026-04-16T09:00:05Z',
          action: { type: 'InProgress' },
        }),
      )

      applyRunEvent(
        createMockRunEvent({
          runId: runId2,
          displayTitle: 'Run 1',
          createdAt: '2026-04-16T09:00:00Z',
          runStartedAt: '2026-04-16T09:00:05Z',
          updatedAt: '2026-04-16T09:00:05Z',
          action: { type: 'InProgress' },
        }),
      )

      applyRunEvent(
        createMockRunEvent({
          runId: runId3,
          displayTitle: 'Run 2',
          createdAt: '2026-04-16T09:00:00Z',
          runStartedAt: '2026-04-16T09:00:05Z',
          updatedAt: '2026-04-16T09:00:05Z',
          action: { type: 'InProgress' },
        }),
      )

      expect(columns().inProgress[0]?.id).toBe(runId1) // 3n (descending)
      expect(columns().inProgress[1]?.id).toBe(runId3) // 2n
      expect(columns().inProgress[2]?.id).toBe(runId2) // 1n
    })

    it('completedRuns tie-breaker uses descending id', () => {
      const runId1 = 3n
      const runId2 = 1n
      const runId3 = 2n

      // All have the same updatedAt - ordering should be determined by id (descending)
      applyRunEvent(
        createMockRunEvent({
          runId: runId1,
          displayTitle: 'Run 3',
          createdAt: '2026-04-16T09:00:00Z',
          runStartedAt: '2026-04-16T09:00:05Z',
          updatedAt: '2026-04-16T09:00:15Z',
          action: { type: 'Completed', data: { conclusion: 'Success' } },
        }),
      )

      applyRunEvent(
        createMockRunEvent({
          runId: runId2,
          displayTitle: 'Run 1',
          createdAt: '2026-04-16T09:00:00Z',
          runStartedAt: '2026-04-16T09:00:05Z',
          updatedAt: '2026-04-16T09:00:15Z',
          action: { type: 'Completed', data: { conclusion: 'Success' } },
        }),
      )

      applyRunEvent(
        createMockRunEvent({
          runId: runId3,
          displayTitle: 'Run 2',
          createdAt: '2026-04-16T09:00:00Z',
          runStartedAt: '2026-04-16T09:00:05Z',
          updatedAt: '2026-04-16T09:00:15Z',
          action: { type: 'Completed', data: { conclusion: 'Success' } },
        }),
      )

      expect(columns().completed[0]?.id).toBe(runId1) // 3n (descending)
      expect(columns().completed[1]?.id).toBe(runId3) // 2n
      expect(columns().completed[2]?.id).toBe(runId2) // 1n
    })
  })

  // Inline fixture helper for jobStatsByRun tests
  const runner = (name: string, id: bigint = 1n): RunnerInfo => ({
    id,
    name,
    groupName: null,
  })

  describe('jobStats', () => {
    it('jobStatsByRun exports JobStats type with correct shape', () => {
      applyRunEvent(
        createMockRunEvent({
          runId: 1n,
          action: { type: 'Requested' },
        }),
      )

      const entry = statsOf(1n)
      expect(entry).toBeDefined()

      // Type-level assertion: variable of type JobStats
      const stats: JobStats = entry!
      expect(typeof stats.completed).toBe('number')
      expect(typeof stats.total).toBe('number')
      expect(stats.runnerSummary === null || typeof stats.runnerSummary === 'string').toBe(true)

      // Shape check: for a run with no jobs, should be { completed: 0, total: 0, runnerSummary: null }
      expect(stats.completed).toBe(0)
      expect(stats.total).toBe(0)
      expect(stats.runnerSummary).toBeNull()
    })

    it('completed count reflects Completed jobs; runnerSummary matches summarizeRunners', () => {
      const runId = 200n

      applyRunEvent(
        createMockRunEvent({
          runId,
          action: { type: 'Requested' },
        }),
      )

      // Add three jobs: one Completed, two Queued
      applyJobEvent({
        jobId: 1n,
        runId,
        org: 'test-org',
        repo: 'test-repo',
        name: 'job-1',
        createdAt: '2026-04-17T00:00:00Z',
        startedAt: null,
        completedAt: null,
        runAttempt: 1,
        action: {
          type: 'Queued',
          data: { labels: [], steps: [] },
        },
      })

      applyJobEvent({
        jobId: 2n,
        runId,
        org: 'test-org',
        repo: 'test-repo',
        name: 'job-2',
        createdAt: '2026-04-17T00:00:00Z',
        startedAt: null,
        completedAt: null,
        runAttempt: 1,
        action: {
          type: 'Completed',
          data: {
            conclusion: 'Success',
            runner: runner('runner-a'),
            labels: [],
            steps: [],
          },
        },
      })

      applyJobEvent({
        jobId: 3n,
        runId,
        org: 'test-org',
        repo: 'test-repo',
        name: 'job-3',
        createdAt: '2026-04-17T00:00:00Z',
        startedAt: null,
        completedAt: null,
        runAttempt: 1,
        action: {
          type: 'Queued',
          data: { labels: [], steps: [] },
        },
      })

      const stats = statsOf(runId)
      expect(stats).toBeDefined()
      expect(stats!.completed).toBe(1)
      expect(stats!.total).toBe(3)
      expect(stats!.runnerSummary).toBe('runner-a')
    })

    it('jobStatsByRun correctly computes counts from jobsByRun state', () => {
      const runId = 400n

      applyRunEvent(
        createMockRunEvent({
          runId,
          action: { type: 'Requested' },
        }),
      )

      // Add three jobs with mixed statuses
      const job1Details = {
        jobId: 1n,
        runId,
        org: 'test-org',
        repo: 'test-repo',
        createdAt: '2026-04-17T00:00:00Z',
        startedAt: null,
        completedAt: null,
        runAttempt: 1,
      }

      const job2Details = {
        jobId: 2n,
        runId,
        org: 'test-org',
        repo: 'test-repo',
        createdAt: '2026-04-17T00:00:01Z',
        startedAt: '2026-04-17T00:00:05Z',
        completedAt: null,
        runAttempt: 1,
      }

      const job3Details = {
        jobId: 3n,
        runId,
        org: 'test-org',
        repo: 'test-repo',
        createdAt: '2026-04-17T00:00:02Z',
        startedAt: '2026-04-17T00:00:05Z',
        completedAt: '2026-04-17T00:00:10Z',
        runAttempt: 1,
      }

      // Job 1: Queued
      applyJobEvent({
        ...job1Details,
        name: 'job-1',
        action: { type: 'Queued', data: { labels: [], steps: [] } },
      })

      // Job 2: InProgress
      applyJobEvent({
        ...job2Details,
        name: 'job-2',
        action: {
          type: 'InProgress',
          data: { runner: null, labels: [], steps: [] },
        },
      })

      // Job 3: Completed
      applyJobEvent({
        ...job3Details,
        name: 'job-3',
        action: {
          type: 'Completed',
          data: {
            conclusion: 'Success',
            runner: null,
            labels: [],
            steps: [],
          },
        },
      })

      // Verify internal state is correct
      const jobs = runStore.getState().jobsByRun.get(runId) || []
      expect(jobs).toHaveLength(3)
      expect(jobs.filter((j) => j.status === 'Queued')).toHaveLength(1)
      expect(jobs.filter((j) => j.status === 'InProgress')).toHaveLength(1)
      expect(jobs.filter((j) => j.status === 'Completed')).toHaveLength(1)

      // Verify jobStatsByRun correctly counts completed jobs
      const stats = statsOf(runId)
      expect(stats!.total).toBe(3)
      expect(stats!.completed).toBe(1)
    })

    it('runnerSummary integrates with summarizeRunners for single runner', () => {
      const runId = 500n

      applyRunEvent(
        createMockRunEvent({
          runId,
          action: { type: 'Requested' },
        }),
      )

      // Add jobs all on the same runner
      applyJobEvent({
        jobId: 1n,
        runId,
        org: 'test-org',
        repo: 'test-repo',
        name: 'job-1',
        createdAt: '2026-04-17T00:00:00Z',
        startedAt: null,
        completedAt: null,
        runAttempt: 1,
        action: {
          type: 'InProgress',
          data: {
            runner: runner('runner-a'),
            labels: [],
            steps: [],
          },
        },
      })

      applyJobEvent({
        jobId: 2n,
        runId,
        org: 'test-org',
        repo: 'test-repo',
        name: 'job-2',
        createdAt: '2026-04-17T00:00:00Z',
        startedAt: null,
        completedAt: null,
        runAttempt: 1,
        action: {
          type: 'InProgress',
          data: {
            runner: runner('runner-a'),
            labels: [],
            steps: [],
          },
        },
      })

      const stats = statsOf(runId)
      expect(stats!.runnerSummary).toBe('runner-a')
    })

    it('runnerSummary integrates with summarizeRunners for multiple runners', () => {
      const runId = 501n

      applyRunEvent(
        createMockRunEvent({
          runId,
          action: { type: 'Requested' },
        }),
      )

      // Add jobs on different runners
      applyJobEvent({
        jobId: 1n,
        runId,
        org: 'test-org',
        repo: 'test-repo',
        name: 'job-1',
        createdAt: '2026-04-17T00:00:00Z',
        startedAt: null,
        completedAt: null,
        runAttempt: 1,
        action: {
          type: 'InProgress',
          data: {
            runner: runner('runner-a'),
            labels: [],
            steps: [],
          },
        },
      })

      applyJobEvent({
        jobId: 2n,
        runId,
        org: 'test-org',
        repo: 'test-repo',
        name: 'job-2',
        createdAt: '2026-04-17T00:00:00Z',
        startedAt: null,
        completedAt: null,
        runAttempt: 1,
        action: {
          type: 'InProgress',
          data: {
            runner: runner('runner-b'),
            labels: [],
            steps: [],
          },
        },
      })

      const stats = statsOf(runId)
      expect(stats!.runnerSummary).toBe('2 runners')
    })
  })

  describe('currentJobsByRun(runStore.getState())', () => {
    it('jobsByRunId returns a readonly map of jobs per run', () => {
      const run1 = 600n
      const run2 = 601n
      const unknownId = 999n

      // Create and apply run events
      applyRunEvent(createMockRunEvent({ runId: run1, action: { type: 'Requested' } }))
      applyRunEvent(createMockRunEvent({ runId: run2, action: { type: 'Requested' } }))

      // Add jobs via applyJobEvent to populate jobsByRun
      // Job 1: Queued for run1
      applyJobEvent({
        jobId: 1n,
        runId: run1,
        org: 'test-org',
        repo: 'test-repo',
        name: 'job-1',
        createdAt: '2026-04-17T00:00:00Z',
        startedAt: null,
        completedAt: null,
        runAttempt: 1,
        action: {
          type: 'Queued',
          data: { labels: [], steps: [] },
        },
      })

      // Job 2: Completed for run1
      applyJobEvent({
        jobId: 2n,
        runId: run1,
        org: 'test-org',
        repo: 'test-repo',
        name: 'job-2',
        createdAt: '2026-04-17T00:00:00Z',
        startedAt: null,
        completedAt: '2026-04-17T00:00:10Z',
        runAttempt: 1,
        action: {
          type: 'Completed',
          data: {
            conclusion: 'Success',
            runner: null,
            labels: [],
            steps: [],
          },
        },
      })

      // Job 3: InProgress for run2
      applyJobEvent({
        jobId: 3n,
        runId: run2,
        org: 'test-org',
        repo: 'test-repo',
        name: 'job-3',
        createdAt: '2026-04-17T00:00:00Z',
        startedAt: '2026-04-17T00:00:05Z',
        completedAt: null,
        runAttempt: 1,
        action: {
          type: 'InProgress',
          data: {
            runner: null,
            labels: [],
            steps: [],
          },
        },
      })

      // Assert jobsByRunId snapshot structure
      expect(currentJobsByRun(runStore.getState()).size).toBe(2)
      expect(currentJobsByRun(runStore.getState()).get(run1)?.length).toBe(2)
      expect(currentJobsByRun(runStore.getState()).get(run2)?.length).toBe(1)
      expect(currentJobsByRun(runStore.getState()).get(unknownId)).toBeUndefined()
    })

    it('jobsByRunId reflects job mutations in real time', () => {
      const run1 = 700n

      applyRunEvent(createMockRunEvent({ runId: run1, action: { type: 'Requested' } }))

      // Initially no jobs
      expect(currentJobsByRun(runStore.getState()).get(run1)).toBeUndefined()

      // Add a job
      applyJobEvent({
        jobId: 1n,
        runId: run1,
        org: 'test-org',
        repo: 'test-repo',
        name: 'job-1',
        createdAt: '2026-04-17T00:00:00Z',
        startedAt: null,
        completedAt: null,
        runAttempt: 1,
        action: { type: 'Queued', data: { labels: [], steps: [] } },
      })

      // Now the job should be in jobsByRunId
      expect(currentJobsByRun(runStore.getState()).get(run1)?.length).toBe(1)

      // Add another job
      applyJobEvent({
        jobId: 2n,
        runId: run1,
        org: 'test-org',
        repo: 'test-repo',
        name: 'job-2',
        createdAt: '2026-04-17T00:00:01Z',
        startedAt: null,
        completedAt: null,
        runAttempt: 1,
        action: { type: 'Queued', data: { labels: [], steps: [] } },
      })

      // Now we should have two jobs
      expect(currentJobsByRun(runStore.getState()).get(run1)?.length).toBe(2)
    })
  })
})
