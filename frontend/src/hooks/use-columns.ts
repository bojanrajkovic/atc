import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { filterRunsByPool } from '@/lib/filters/pool'
import type { Columns } from '@/lib/roving/geometry'
import {
  completedRuns,
  currentJobsByRun,
  inProgressRuns,
  type JobsByRun,
  queuedRuns,
  runStore,
} from '@/lib/stores/runs'
import { uiStore } from '@/lib/stores/ui'

/** Returns the runs in the queued, in-progress, and completed columns, before the pool filter. */
export function useColumns(): Columns {
  const runs = useStore(runStore, (s) => s.runs)
  const displayTtlSeconds = useStore(runStore, (s) => s.displayTtlSeconds)
  // The clock ticks every second, but the caller re-renders only when a run expires.
  const completed = useStore(
    uiStore,
    useShallow((s) => completedRuns(runs, displayTtlSeconds, s.nowMs)),
  )
  return [queuedRuns(runs), inProgressRuns(runs), completed]
}

const NO_JOBS: JobsByRun = new Map()

/** Returns the runs in each kanban column that match the pool filter. */
export function useVisibleColumns(): Columns {
  const [queued, inProgress, completed] = useColumns()
  const runs = useStore(runStore, (s) => s.runs)
  const filter = useStore(uiStore, (s) => s.activePoolFilter)
  // Only the filter reads jobs, so without a filter, a job event doesn't re-render the board.
  const jobsByRun = useStore(runStore, (s) => (filter === null ? NO_JOBS : s.jobsByRun))

  const jobs = currentJobsByRun({ runs, jobsByRun })
  return [
    filterRunsByPool(queued, jobs, filter),
    filterRunsByPool(inProgress, jobs, filter),
    filterRunsByPool(completed, jobs, filter),
  ]
}
