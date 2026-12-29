import { Meter } from '@base-ui/react/meter'
import { cn } from 'cn'

/** Returns the color for a pool that is `ratio` full: green, amber from 70%, red when full. */
export function capacityColor(ratio: number): string {
  if (ratio >= 1) return 'bg-failed'
  if (ratio >= 0.7) return 'bg-running'
  return 'bg-success'
}

export function CapacityBar({ used, total }: { used: number; total: number }) {
  return (
    <Meter.Root
      aria-label="Pool capacity"
      value={Math.min(used, total)}
      // Base UI divides by max, and an operator can declare a capacity of 0.
      max={Math.max(total, 1)}
      getAriaValueText={() => `${used} of ${total}`}
      className="w-full"
    >
      <Meter.Track className="h-1.5 overflow-hidden rounded-full bg-muted">
        <Meter.Indicator
          className={cn('rounded-full transition-all', capacityColor(total > 0 ? used / total : 0))}
        />
      </Meter.Track>
    </Meter.Root>
  )
}
