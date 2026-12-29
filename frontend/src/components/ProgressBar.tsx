import { Progress } from '@/components/ui/progress'

/** Shows how many of a run's jobs have finished, as a bar and as text. */
export function ProgressBar({ completed, total }: { completed: number; total: number }) {
  return (
    <div className="run-card-progress flex items-center gap-2 compact:hidden">
      <Progress
        aria-label="Jobs"
        value={completed}
        // Base UI divides by max, and a run can arrive before its jobs.
        max={Math.max(total, 1)}
        getAriaValueText={() => (total === 0 ? 'No jobs' : `${completed} of ${total}`)}
        className="flex-1 **:data-[slot=progress-indicator]:bg-(--status-color)"
      />
      <span className="text-xs text-muted-foreground tabular-nums">
        Jobs {completed} of {total}
      </span>
    </div>
  )
}
