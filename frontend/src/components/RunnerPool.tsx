import { cn } from 'cn'
import { Badge } from '@/components/ui/badge'
import type { RunnerPoolStats } from '@/lib/types/generated/RunnerPoolStats'
import { CapacityBar } from './CapacityBar'
import { NumberCard } from './NumberCard'

function Capacity({ total, running }: Pick<RunnerPoolStats, 'total' | 'running'>) {
  switch (total.kind) {
    case 'Bounded':
      return <CapacityBar used={running} total={total.value} />
    case 'Unbounded':
      return 'running, no limit'
    case 'Undeclared':
      return 'running'
    default:
      throw new Error(`unhandled RunnerPoolTotal: ${JSON.stringify(total satisfies never)}`)
  }
}

export interface RunnerPoolProps extends Pick<RunnerPoolStats, 'running' | 'queued' | 'total'> {
  label: string
  isActiveFilter: boolean
}

export function RunnerPool({ label, running, queued, total, isActiveFilter }: RunnerPoolProps) {
  return (
    <NumberCard
      label={label}
      aria-label={`${label} runner pool`}
      data-testid={`runner-pool-${label}`}
      className={cn('runner-pool', isActiveFilter && 'is-active-filter ring-2 ring-ring')}
      value={
        <>
          {running}
          {total.kind === 'Bounded' && (
            <span className="text-base font-normal text-muted-foreground">/{total.value}</span>
          )}
        </>
      }
      badge={queued > 0 && <Badge variant="secondary">+{queued} queued</Badge>}
    >
      <Capacity total={total} running={running} />
    </NumberCard>
  )
}
