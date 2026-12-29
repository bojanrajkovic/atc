import { poolKey } from '@/lib/filters/pool'
import type { Job } from '@/lib/types/generated/Job'
import type { RunnerPoolCapacity } from '@/lib/types/generated/RunnerPoolCapacity'
import type { RunnerPoolStats } from '@/lib/types/generated/RunnerPoolStats'
import type { RunnerPoolTotal } from '@/lib/types/generated/RunnerPoolTotal'
import { currentJobsByRun, type RunState } from './runs'

/** Derives runner pool statistics from a flat job list and merges in
 *  operator-declared capacities by canonical label-set key.
 *
 *  - LabelSet equivalence: dedupe via Set, then sort.
 *  - Collision-free map key: JSON.stringify on the deduped sorted array.
 *  - Three-state `total`: `Bounded(n)` when the operator declared an integer
 *    `capacity`, `Unbounded` when the operator declared `capacity: null`,
 *    `Undeclared` when the pool is observed via webhook traffic only.
 *  - Capacity merge: keyed by `poolKey()` (ADR 0001) so insertion-order
 *    differences between the wire payload and the derived label set don't
 *    affect the match. */
export function computePoolStats(
  jobs: readonly Job[],
  capacities: readonly RunnerPoolCapacity[] = [],
): RunnerPoolStats[] {
  const statsMap = new Map<string, RunnerPoolStats>()

  // Build the capacity lookup once per call. `poolKey()` re-sorts on its own,
  // so wire-side canonical order doesn't have to match JS's sort order.
  const capacityByKey = new Map<string, number | null>()
  for (const cap of capacities) {
    capacityByKey.set(poolKey(cap.labels), cap.capacity)
  }

  for (const job of jobs) {
    if (job.status === 'Waiting' || job.status === 'Completed') continue

    const sortedLabels = [...new Set(job.labels)].sort()
    const key = JSON.stringify(sortedLabels)
    if (!statsMap.has(key)) {
      const lookupKey = poolKey(sortedLabels)
      const total: RunnerPoolTotal = capacityByKey.has(lookupKey)
        ? capacityByKey.get(lookupKey) === null
          ? { kind: 'Unbounded' }
          : { kind: 'Bounded', value: capacityByKey.get(lookupKey) as number }
        : { kind: 'Undeclared' }
      statsMap.set(key, {
        labels: sortedLabels,
        queued: 0,
        running: 0,
        groupName: null,
        total,
      })
    }
    const entry = statsMap.get(key)!

    if (job.status === 'Queued') {
      entry.queued++
    } else if (job.status === 'InProgress') {
      entry.running++
      if (job.runner?.groupName != null) {
        entry.groupName = job.runner.groupName
      }
    }
  }

  return [...statsMap.values()].sort((a, b) => {
    const la = a.labels
    const lb = b.labels
    const len = Math.min(la.length, lb.length)
    for (let i = 0; i < len; i++) {
      if (la[i]! < lb[i]!) return -1
      if (la[i]! > lb[i]!) return 1
    }
    return la.length - lb.length
  })
}

/** Returns the jobs that are using a runner or waiting for one. */
function liveJobs(state: Pick<RunState, 'runs' | 'jobsByRun'>): Job[] {
  // When a run is cancelled, GitHub doesn't send an event for its queued jobs, so a completed run
  // can still have jobs with the status `Queued`. Skip those jobs. Keep a job whose attempt is
  // later than the run's, because it belongs to a re-run whose run event hasn't arrived yet.
  return [...currentJobsByRun(state)].flatMap(([runId, jobs]) => {
    const run = state.runs.get(runId)
    if (run?.status !== 'Completed') return jobs
    return jobs.filter((job) => job.runAttempt > run.runAttempt)
  })
}

/** Computes pool statistics from the jobs that can still use a runner. */
export function runnerPools(
  state: Pick<RunState, 'runs' | 'jobsByRun' | 'runnerPoolCapacities'>,
): RunnerPoolStats[] {
  return computePoolStats(liveJobs(state), state.runnerPoolCapacities)
}

/** Returns the creation time of the queued job that has waited longest, or null if none is queued. */
export function oldestQueuedAt(state: Pick<RunState, 'runs' | 'jobsByRun'>): string | null {
  const queuedAt = liveJobs(state)
    .filter((job) => job.status === 'Queued')
    .map((job) => job.createdAt)
  // Timestamps are all ISO 8601, so they sort as strings.
  return queuedAt.sort()[0] ?? null
}
