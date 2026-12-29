import { Progress as ProgressPrimitive } from '@base-ui/react/progress'
import { Progress, ProgressTrack } from '@/components/ui/progress'
import { resolveJobStatusKey, statusStyle } from '@/lib/format/status-key'
import { jobStats } from '@/lib/stores/runs'
import type { Job } from '@/lib/types/generated/Job'

// With more jobs, the segments get too narrow to tell apart on a card.
const MAX_SEGMENTS = 20

/**
 * Shows how many of a run's jobs have finished, as a bar and as text. The bar has a segment for each
 * job, in the job's status color.
 */
export function ProgressBar({ jobs }: { jobs: readonly Job[] }) {
  const { completed, failed, total } = jobStats(jobs)
  const failedText = failed === 0 ? '' : `${failed} failed`
  const shared = {
    'aria-label': 'Jobs',
    value: completed,
    // A run can arrive before its jobs, and Base UI divides by max, so max must be at least 1.
    max: Math.max(total, 1),
    getAriaValueText: () =>
      total === 0 ? 'No jobs' : [`${completed} of ${total}`, failedText].filter(Boolean).join(', '),
  }

  return (
    <div className="run-card-progress flex items-center gap-2 text-xs text-muted-foreground tabular-nums compact:hidden">
      {total === 0 || total > MAX_SEGMENTS ? (
        <Progress
          {...shared}
          className="flex-1 **:data-[slot=progress-indicator]:bg-(--status-color)"
        />
      ) : (
        <ProgressPrimitive.Root {...shared} className="flex-1">
          <ProgressTrack className="gap-0.5 bg-transparent">
            {jobs.map((job) => (
              <span
                key={job.id}
                style={statusStyle(resolveJobStatusKey(job))}
                className="h-full flex-1 bg-(--status-color)"
              />
            ))}
          </ProgressTrack>
        </ProgressPrimitive.Root>
      )}
      <span>
        Jobs {completed} of {total}
      </span>
      {failedText && (
        <span style={statusStyle('Failure')} className="text-(--status-color)">
          {failedText}
        </span>
      )}
    </div>
  )
}
