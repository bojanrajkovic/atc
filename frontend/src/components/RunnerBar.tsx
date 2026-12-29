import { useStore } from 'zustand'
import { useRunnerPools } from '@/hooks/use-runner-pools'
import { poolKey } from '@/lib/filters/pool'
import { poolLabels } from '@/lib/format/pool-labels'
import { uiStore } from '@/lib/stores/ui'
import { RunnerPool } from './RunnerPool'

export function RunnerBar() {
  const pools = useRunnerPools()
  const labels = poolLabels(pools)
  const activeFilter = useStore(uiStore, (s) => s.activePoolFilter)

  if (pools.length === 0) {
    return <p className="text-sm text-muted-foreground">No active runners</p>
  }
  return (
    <ul aria-label="Runner pools" className="flex items-center gap-4">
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
    </ul>
  )
}
