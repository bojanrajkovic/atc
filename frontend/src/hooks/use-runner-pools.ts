import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { oldestQueuedAt, runnerPools } from '@/lib/stores/runners'
import { type RunState, runStore } from '@/lib/stores/runs'
import type { RunnerPoolStats } from '@/lib/types/generated/RunnerPoolStats'

const selectJobState = ({ runs, jobsByRun, runnerPoolCapacities }: RunState) => ({
  runs,
  jobsByRun,
  runnerPoolCapacities,
})

export function useRunnerPools(): readonly RunnerPoolStats[] {
  return runnerPools(useStore(runStore, useShallow(selectJobState)))
}

/** Returns when the job that has waited longest for a runner was created, or null if none waits. */
export function useOldestQueuedAt(): string | null {
  return oldestQueuedAt(useStore(runStore, useShallow(selectJobState)))
}
