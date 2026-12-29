import { useStore } from 'zustand'
import { useOldestQueuedAt, useRunnerPools } from '@/hooks/use-runner-pools'
import { poolKey } from '@/lib/filters/pool'
import { formatDuration, parseIso } from '@/lib/format/duration'
import { poolLabels } from '@/lib/format/pool-labels'
import { uiStore } from '@/lib/stores/ui'
import { NumberCard } from './NumberCard'
import { RunnerPool } from './RunnerPool'

function LongestWait({ since }: { since: string }) {
  const wait = useStore(uiStore, (s) =>
    formatDuration({ kind: 'live', startMs: parseIso(since), nowMs: s.nowMs }),
  )
  return <span className="tabular-nums">longest {wait}</span>
}

/** Shows how many jobs are waiting for a runner, and how busy each runner pool is. */
export function RunnerBar() {
  const pools = useRunnerPools()
  const oldestQueuedAt = useOldestQueuedAt()
  const labels = poolLabels(pools)
  const activeFilter = useStore(uiStore, (s) => s.activePoolFilter)

  return (
    // The cards scroll sideways on a phone and wrap on wider screens. The height limit leaves room
    // for the board when there are many pools or the window is short.
    <ul
      data-runner-bar
      aria-label="Runners"
      className="thin-scrollbar grid max-h-[35dvh] shrink-0 gap-3 overflow-y-auto px-4 pt-4 pb-0.5 max-sm:auto-cols-[10rem] max-sm:grid-flow-col max-sm:overflow-x-auto sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]"
    >
      <li>
        <NumberCard
          label="Waiting for a runner"
          value={pools.reduce((sum, pool) => sum + pool.queued, 0)}
        >
          {oldestQueuedAt === null ? 'jobs' : <LongestWait since={oldestQueuedAt} />}
        </NumberCard>
      </li>
      {pools.map((pool, index) => (
        <li key={pool.labels.join()}>
          <RunnerPool
            label={labels[index] ?? ''}
            running={pool.running}
            queued={pool.queued}
            total={pool.total}
            isActiveFilter={poolKey(pool.labels) === activeFilter}
          />
        </li>
      ))}
      {pools.length === 0 && (
        <li className="self-center text-sm text-muted-foreground">No active runners</li>
      )}
    </ul>
  )
}
