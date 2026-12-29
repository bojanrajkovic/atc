import { connectionStore } from '@/lib/stores/connection'
import { paletteStore } from '@/lib/stores/palette'
import {
  completedRuns,
  currentJobs,
  inProgressRuns,
  type JobStats,
  jobStats,
  queuedRuns,
  runStore,
} from '@/lib/stores/runs'
import { uiStore } from '@/lib/stores/ui'
import type { JobEventEnvelope } from '@/lib/types/generated/JobEventEnvelope'
import type { RunEventEnvelope } from '@/lib/types/generated/RunEventEnvelope'
import type { WorkflowRun } from '@/lib/types/generated/WorkflowRun'

export function applyRunEvent(data: RunEventEnvelope): void {
  runStore.getState().applyEvents([{ type: 'Run', data }])
}

export function applyJobEvent(data: JobEventEnvelope): void {
  runStore.getState().applyEvents([{ type: 'Job', data }])
}

/** The runs in each column of the board, before any runner pool filter. */
export function columns(): Record<'queued' | 'inProgress' | 'completed', WorkflowRun[]> {
  const { runs, displayTtlSeconds } = runStore.getState()
  return {
    queued: queuedRuns(runs),
    inProgress: inProgressRuns(runs),
    completed: completedRuns(runs, displayTtlSeconds, uiStore.getState().nowMs),
  }
}

export function statsOf(runId: bigint): JobStats {
  return jobStats(currentJobs(runStore.getState(), runId))
}

/** Puts every store back to how it was when the page loaded. */
export function resetStores(): void {
  runStore.setState(runStore.getInitialState(), true)
  connectionStore.setState(connectionStore.getInitialState(), true)
  uiStore.setState(uiStore.getInitialState(), true)
  paletteStore.setState(paletteStore.getInitialState(), true)
}
