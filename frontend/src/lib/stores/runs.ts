import { createStore } from 'zustand/vanilla'
import { summarizeRunners } from '@/lib/format/runners'
import type { Job } from '@/lib/types/generated/Job'
import type { JobEventEnvelope } from '@/lib/types/generated/JobEventEnvelope'
import type { JobStatus } from '@/lib/types/generated/JobStatus'
import type { RunEventEnvelope } from '@/lib/types/generated/RunEventEnvelope'
import type { RunnerPoolCapacity } from '@/lib/types/generated/RunnerPoolCapacity'
import type { RunStatus } from '@/lib/types/generated/RunStatus'
import type { WebhookEvent } from '@/lib/types/generated/WebhookEvent'
import type { WorkflowRun } from '@/lib/types/generated/WorkflowRun'

export type RunMap = ReadonlyMap<bigint, WorkflowRun>
export type JobsByRun = ReadonlyMap<bigint, readonly Job[]>

export interface JobStats {
  readonly completed: number
  /** The number of jobs that failed or timed out. `completed` includes them. */
  readonly failed: number
  readonly total: number
  readonly runnerSummary: string | null
}

export interface RunState {
  readonly runs: RunMap
  /** Every job received for a run, including jobs from earlier attempts. See `currentJobs`. */
  readonly jobsByRun: JobsByRun
  readonly runnerPoolCapacities: readonly RunnerPoolCapacity[]
  /** How long a completed run stays visible. 0 turns the filter off. */
  readonly displayTtlSeconds: number

  /**
   * Applies a batch of events with a single store update. Each update runs every subscriber's
   * selector, so one update per event would repeat that work for each event in a burst.
   */
  applyEvents(events: readonly WebhookEvent[]): void
  applyConfigUpdate(runnerPoolCapacities: readonly RunnerPoolCapacity[]): void
  loadSnapshot(
    runs: readonly WorkflowRun[],
    jobs: readonly Job[],
    runnerPoolCapacities?: readonly RunnerPoolCapacity[],
    displayTtlSeconds?: number,
  ): void
  clear(): void
}

function statusOf(action: RunEventEnvelope['action']): RunStatus | null {
  switch (action.type) {
    case 'Requested':
      return 'Queued'
    case 'InProgress':
      return 'InProgress'
    case 'Completed':
      return 'Completed'
    default:
      // A newer server can send an action that this build doesn't know. Return null so that the
      // caller skips the event, because throwing would discard the whole batch.
      action satisfies never
      return null
  }
}

/**
 * Returns the run after an event, or `existing` when the event doesn't apply. Never mutates
 * `existing`, because subscribers detect changes by reference.
 */
function nextRun(
  existing: WorkflowRun | undefined,
  envelope: RunEventEnvelope,
): WorkflowRun | undefined {
  const status = statusOf(envelope.action)
  if (status === null) return existing
  const conclusion = envelope.action.type === 'Completed' ? envelope.action.data.conclusion : null

  // An older server omits runAttempt during a rolling deploy, although the type requires it.
  const runAttempt = envelope.runAttempt ?? 1

  // A delayed event from an earlier attempt must not overwrite a newer attempt. Both backend stores
  // reject it too.
  if (existing !== undefined && runAttempt < existing.runAttempt) return existing

  // A re-run keeps its run ID and raises the attempt. The earlier attempt's conclusion and
  // completedAt must not carry over, or the reopened run would still look finished.
  const sameAttempt = existing?.runAttempt === runAttempt ? existing : undefined

  // Without this, a Completed event would leave completedAt unset and the run would never expire.
  const completedAt = envelope.completedAt ?? sameAttempt?.completedAt

  return {
    ...sameAttempt,
    id: envelope.runId,
    org: sameAttempt?.org ?? envelope.org,
    repo: sameAttempt?.repo ?? envelope.repo,
    // GitHub omits workflow metadata on in_progress events, so it carries over between attempts.
    workflowName: envelope.workflowName ?? existing?.workflowName ?? null,
    workflowPath: envelope.workflowPath ?? existing?.workflowPath ?? null,
    branch: envelope.branch,
    headSha: envelope.headSha,
    commitMessage: envelope.commitMessage,
    event: sameAttempt?.event ?? envelope.triggerEvent,
    displayTitle: envelope.displayTitle,
    status,
    conclusion: conclusion ?? sameAttempt?.conclusion ?? null,
    htmlUrl: envelope.htmlUrl,
    createdAt: sameAttempt?.createdAt ?? envelope.createdAt,
    runStartedAt: envelope.runStartedAt ?? sameAttempt?.runStartedAt ?? null,
    updatedAt: envelope.updatedAt,
    runAttempt,
    ...(completedAt === undefined ? {} : { completedAt }),
  }
}

type JobFields = Pick<Job, 'status' | 'conclusion' | 'runner' | 'labels' | 'steps'>

function jobFieldsOf(action: JobEventEnvelope['action']): JobFields | null {
  switch (action.type) {
    case 'Queued':
    case 'Waiting':
      return { status: action.type, conclusion: null, runner: null, ...action.data }
    case 'InProgress':
      return { status: 'InProgress', conclusion: null, ...action.data }
    case 'Completed':
      return { status: 'Completed', ...action.data }
    default:
      action satisfies never
      return null
  }
}

/** Returns a run's jobs after an event, or `existing` when the event doesn't apply. */
function nextJobs(existing: readonly Job[], envelope: JobEventEnvelope): readonly Job[] {
  const fields = jobFieldsOf(envelope.action)
  if (fields === null) return existing

  const index = existing.findIndex((job) => job.id === envelope.jobId)
  const previous = existing[index]
  const job: Job = {
    ...fields,
    id: envelope.jobId,
    name: envelope.name,
    runId: envelope.runId,
    conclusion: fields.conclusion ?? previous?.conclusion ?? null,
    runner: fields.runner ?? previous?.runner ?? null,
    createdAt: envelope.createdAt,
    startedAt: envelope.startedAt ?? previous?.startedAt ?? null,
    completedAt: envelope.completedAt ?? previous?.completedAt ?? null,
    runAttempt: envelope.runAttempt ?? 1,
  }

  return previous === undefined ? [...existing, job] : existing.with(index, job)
}

const NO_JOBS: readonly Job[] = []

const EMPTY = {
  runs: new Map(),
  jobsByRun: new Map(),
  runnerPoolCapacities: [],
  displayTtlSeconds: 0,
} satisfies Partial<RunState>

export const runStore = createStore<RunState>()((set, get) => ({
  ...EMPTY,

  applyEvents: (events) => {
    const before = get()
    const runs = new Map(before.runs)
    const jobsByRun = new Map(before.jobsByRun)
    let runsChanged = false
    let jobsChanged = false

    for (const event of events) {
      const { runId } = event.data
      if (event.type === 'Run') {
        const existing = runs.get(runId)
        const run = nextRun(existing, event.data)
        if (run === undefined || run === existing) continue
        runs.set(runId, run)
        runsChanged = true
      } else {
        const existing = jobsByRun.get(runId) ?? NO_JOBS
        const jobs = nextJobs(existing, event.data)
        if (jobs === existing) continue
        jobsByRun.set(runId, jobs)
        jobsChanged = true
      }
    }

    // An unchanged map keeps its reference, so its subscribers don't re-render.
    if (runsChanged || jobsChanged) {
      set({
        runs: runsChanged ? runs : before.runs,
        jobsByRun: jobsChanged ? jobsByRun : before.jobsByRun,
      })
    }
  },

  applyConfigUpdate: (runnerPoolCapacities) => set({ runnerPoolCapacities }),

  loadSnapshot: (runs, jobs, runnerPoolCapacities = [], displayTtlSeconds = 0) => {
    // An older server omits runAttempt during a rolling deploy. Without the default, every attempt
    // comparison would be false and every job would be hidden.
    const jobsByRun = new Map<bigint, Job[]>()
    for (const job of jobs) {
      const normalized = { ...job, runAttempt: job.runAttempt ?? 1 }
      const siblings = jobsByRun.get(job.runId)
      if (siblings === undefined) jobsByRun.set(job.runId, [normalized])
      else siblings.push(normalized)
    }

    set({
      runs: new Map(runs.map((run) => [run.id, { ...run, runAttempt: run.runAttempt ?? 1 }])),
      jobsByRun,
      runnerPoolCapacities,
      displayTtlSeconds,
    })
  },

  clear: () => set(EMPTY),
}))

/**
 * Returns whether a completed run or job is past the display TTL. A row exactly at the cutoff stays
 * visible. The server applies the same check in SQL.
 *
 * A row without `completedAt` never expires. An older server omits the field, and rows that
 * completed before the column existed don't have a value.
 */
function isExpired(
  status: RunStatus | JobStatus,
  completedAt: string | null | undefined,
  displayTtlSeconds: number,
  nowMs: number,
): boolean {
  if (displayTtlSeconds === 0 || status !== 'Completed' || !completedAt) return false
  return nowMs - Date.parse(completedAt) > displayTtlSeconds * 1000
}

function compare<T extends string | bigint>(a: T, b: T): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}

/** Returns queued runs, oldest first. */
export function queuedRuns(runs: RunMap): WorkflowRun[] {
  return [...runs.values()]
    .filter((run) => run.status === 'Queued')
    .sort((a, b) => compare(a.createdAt, b.createdAt) || compare(a.id, b.id))
}

/** Returns in-progress runs, most recently started first. */
export function inProgressRuns(runs: RunMap): WorkflowRun[] {
  return [...runs.values()]
    .filter((run) => run.status === 'InProgress')
    .sort(
      (a, b) =>
        compare(b.runStartedAt ?? b.createdAt, a.runStartedAt ?? a.createdAt) ||
        compare(b.id, a.id),
    )
}

/** Returns completed runs inside the display TTL, most recently updated first. */
export function completedRuns(
  runs: RunMap,
  displayTtlSeconds: number,
  nowMs: number,
): WorkflowRun[] {
  return [...runs.values()]
    .filter(
      (run) =>
        run.status === 'Completed' &&
        !isExpired(run.status, run.completedAt, displayTtlSeconds, nowMs),
    )
    .sort((a, b) => compare(b.updatedAt, a.updatedAt) || compare(b.id, a.id))
}

/**
 * Returns a run's jobs from its current attempt or a later one. GitHub gives each attempt new job
 * IDs under the same run ID. Later attempts are included because a re-run's jobs can arrive before
 * the run's own event. If the run itself hasn't arrived yet, this returns all of its jobs.
 */
export function currentJobs(
  { runs, jobsByRun }: Pick<RunState, 'runs' | 'jobsByRun'>,
  runId: bigint,
): readonly Job[] {
  const jobs = jobsByRun.get(runId) ?? NO_JOBS
  const attempt = runs.get(runId)?.runAttempt
  if (attempt === undefined || jobs.every((job) => job.runAttempt >= attempt)) return jobs
  return jobs.filter((job) => job.runAttempt >= attempt)
}

/** Calls `currentJobs` for every run that has jobs. */
export function currentJobsByRun(state: Pick<RunState, 'runs' | 'jobsByRun'>): JobsByRun {
  return new Map([...state.jobsByRun.keys()].map((runId) => [runId, currentJobs(state, runId)]))
}

export function jobStats(jobs: readonly Job[]): JobStats {
  return {
    completed: jobs.filter((job) => job.status === 'Completed').length,
    failed: jobs.filter(({ conclusion }) => conclusion === 'Failure' || conclusion === 'TimedOut')
      .length,
    total: jobs.length,
    runnerSummary: summarizeRunners(jobs),
  }
}
