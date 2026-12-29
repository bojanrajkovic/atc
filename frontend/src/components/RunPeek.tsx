import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { Kbd } from '@/components/ui/kbd'
import { computeDurationText } from '@/lib/format/duration-text'
import { resolveStatusKey, statusKeyToHumanLabel } from '@/lib/format/status-key'
import { currentJobs, jobStats, runStore } from '@/lib/stores/runs'
import { uiStore } from '@/lib/stores/ui'
import type { WorkflowRun } from '@/lib/types/generated/WorkflowRun'
import { StatusIcon } from './StatusIcon'

/** The contents of the card that appears when the pointer rests on a run. */
export function RunPeek({ run }: { run: WorkflowRun }) {
  const jobs = useStore(
    runStore,
    useShallow((s) => currentJobs(s, run.id)),
  )
  const duration = useStore(uiStore, (s) => computeDurationText(run, s.nowMs))
  const statusKey = resolveStatusKey(run)
  const { total, runnerSummary } = jobStats(jobs)
  const steps = jobs.flatMap((job) => job.steps)
  const stepsCompleted = steps.filter((step) => step.status === 'Completed').length

  const rows = [
    ['Status', statusKeyToHumanLabel(statusKey)],
    ['Jobs', total],
    ['Steps complete', `${stepsCompleted}/${steps.length}`],
    ['Duration', duration],
    ...(runnerSummary === null ? [] : [['Runner', runnerSummary]]),
  ]

  return (
    <>
      <h4 className="flex gap-1.5 font-medium">
        <StatusIcon value={statusKey} />
        <span className="truncate">{run.displayTitle}</span>
      </h4>
      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs tabular-nums">
        {rows.map(([label, value]) => (
          <div key={label} className="col-span-full grid grid-cols-subgrid">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right font-medium first-of-type:truncate">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 border-t pt-2 text-xs text-muted-foreground">
        Click or press <Kbd>Enter</Kbd> for details
      </p>
    </>
  )
}
