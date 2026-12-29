import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { runnerPools } from '@/lib/stores/runners'
import { runStore } from '@/lib/stores/runs'
import type { RunnerPoolStats } from '@/lib/types/generated/RunnerPoolStats'

export function useRunnerPools(): readonly RunnerPoolStats[] {
  const state = useStore(
    runStore,
    useShallow(({ runs, jobsByRun, runnerPoolCapacities }) => ({
      runs,
      jobsByRun,
      runnerPoolCapacities,
    })),
  )
  return runnerPools(state)
}
