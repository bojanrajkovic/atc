import { cn } from 'cn'
import { Badge } from '@/components/ui/badge'
import type { RunnerPoolStats } from '@/lib/types/generated/RunnerPoolStats'
import { CapacityBar, capacityColor } from './CapacityBar'

function dotColor({ total, running }: Pick<RunnerPoolStats, 'total' | 'running'>): string {
  if (total.kind === 'Bounded' && total.value > 0) return capacityColor(running / total.value)
  return running > 0 ? 'bg-success' : 'bg-muted-foreground'
}

function Capacity({ total, running }: Pick<RunnerPoolStats, 'total' | 'running'>) {
  switch (total.kind) {
    case 'Bounded':
      return (
        <>
          <CapacityBar used={running} total={total.value} />
          <span className="font-mono text-xs tabular-nums">
            {running}/{total.value}
          </span>
        </>
      )
    case 'Unbounded':
      return (
        <>
          <span className="font-mono text-xs tabular-nums">{running}</span>
          <span
            role="img"
            aria-label="unbounded capacity"
            title="Unbounded — no declared ceiling"
            data-testid="unbounded-affordance"
            className="text-xs text-muted-foreground"
          >
            ∞
          </span>
        </>
      )
    case 'Undeclared':
      return <span className="font-mono text-xs tabular-nums">{running}</span>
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
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form controls
    <div
      role="group"
      aria-label={`${label} runner pool`}
      data-testid={`runner-pool-${label}`}
      className={cn(
        'runner-pool flex items-center gap-2 text-sm whitespace-nowrap',
        isActiveFilter && 'is-active-filter rounded-md bg-muted px-1.5 ring-2 ring-ring',
      )}
    >
      <span
        aria-hidden="true"
        className={cn('size-2 shrink-0 rounded-full', dotColor({ total, running }))}
      />
      <span className="max-w-[12ch] truncate text-muted-foreground md:max-w-none">{label}</span>
      <Capacity total={total} running={running} />
      {queued > 0 && <Badge variant="secondary">+{queued} queued</Badge>}
    </div>
  )
}
