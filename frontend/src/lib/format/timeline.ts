import type { Job } from '@/lib/types/generated/Job'
import type { WorkflowRun } from '@/lib/types/generated/WorkflowRun'
import { parseIso } from './duration'

type JobTimes = Pick<Job, 'id' | 'status' | 'createdAt' | 'startedAt' | 'completedAt'>

/** Part of a timeline. Both numbers are percentages of its width. */
export interface TimelineSpan {
  readonly left: number
  readonly width: number
}

export interface TimelineRow<T> {
  readonly job: T
  /** The time from the job's creation to its start. */
  readonly waiting: TimelineSpan
  readonly waitedMs: number
  /** Null until the job starts. */
  readonly running: TimelineSpan | null
}

/**
 * Lays out a run's jobs on one time axis. The axis starts when the first job was created. For a
 * completed run, it ends when the last job ended. Otherwise, it ends at the current time. The oldest
 * job is first, so rows don't change places as jobs start and finish.
 */
export function computeTimeline<T extends JobTimes>(
  run: Pick<WorkflowRun, 'status'>,
  jobs: readonly T[],
  nowMs: number,
): TimelineRow<T>[] {
  const times = jobs.map((job) => {
    const created = parseIso(job.createdAt)
    // For a job that's still waiting, GitHub sets `startedAt` to the creation time.
    const hasStarted = job.status === 'InProgress' || job.status === 'Completed'
    const started =
      hasStarted && job.startedAt !== null ? Math.max(created, parseIso(job.startedAt)) : null
    const completed = job.completedAt === null ? null : parseIso(job.completedAt)
    return { job, created, started, completed }
  })
  const startMs = Math.min(...times.map(({ created }) => created))
  const latest = Math.max(
    ...times.map(({ created, started, completed }) => Math.max(completed ?? 0, started ?? created)),
  )
  // The browser's clock can be behind GitHub's, so the axis always reaches the latest job time.
  const endMs = run.status === 'Completed' ? latest : Math.max(latest, nowMs)
  const durationMs = endMs - startMs

  // GitHub reports that some skipped jobs ended before they started, so `to` can be before `from`.
  const span = (from: number, to: number): TimelineSpan => ({
    left: durationMs === 0 ? 0 : ((from - startMs) / durationMs) * 100,
    width: durationMs === 0 ? 0 : (Math.max(0, to - from) / durationMs) * 100,
  })

  return times
    .sort((a, b) => a.created - b.created || (a.job.id < b.job.id ? -1 : 1))
    .map(({ job, created, started, completed }) => {
      const waitEnd = started ?? completed ?? endMs
      return {
        job,
        waiting: span(created, waitEnd),
        waitedMs: Math.max(0, waitEnd - created),
        running: started === null ? null : span(started, completed ?? endMs),
      }
    })
}
