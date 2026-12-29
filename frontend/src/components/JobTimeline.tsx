import { useEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceLine,
  TraceTitle,
} from '@/components/ui/trace'
import { formatDuration } from '@/lib/format/duration'
import { computeJobDurationText } from '@/lib/format/duration-text'
import { resolveJobStatusKey, statusStyle } from '@/lib/format/status-key'
import { computeStepDurationText, computeStepStatusKey } from '@/lib/format/step-helpers'
import { computeTimeline, type TimelineRow, type TimelineSpan } from '@/lib/format/timeline'
import { uiStore } from '@/lib/stores/ui'
import type { Job } from '@/lib/types/generated/Job'
import type { Step } from '@/lib/types/generated/Step'
import type { WorkflowRun } from '@/lib/types/generated/WorkflowRun'
import { StatusIcon } from './StatusIcon'

const elapsed = (ms: number) => formatDuration({ kind: 'static', startMs: 0, endMs: ms })

/** Returns a bar's CSS position. A very short bar is still 3px wide and stays inside the track. */
const place = ({ left, width }: TimelineSpan) => ({
  left: `min(${left}%, 100% - 3px)`,
  width: `max(${width}%, 3px)`,
})

function Bars({ waiting, waitedMs, running }: TimelineRow<Job>) {
  const waited = running === null ? undefined : `waited ${elapsed(waitedMs)} to start`
  return (
    <span
      title={waited}
      className="job-bars relative h-2 min-w-0 flex-1 rounded-full bg-muted/60 max-sm:order-last max-sm:basis-full"
    >
      {/* A waiting job's duration text gives the wait, so this is only for started jobs. */}
      <span className="sr-only">{waited}</span>
      <span
        className="absolute top-1/2 -translate-y-1/2 border-t-2 border-dashed border-queued"
        style={place(waiting)}
      />
      {running !== null && (
        <span
          className="absolute inset-y-0 rounded-full bg-(--status-color)"
          style={place(running)}
        />
      )}
    </span>
  )
}

function StepList({ steps }: { steps: readonly Step[] }) {
  return (
    <ol className="step-list flex flex-col gap-2">
      {steps.map((step) => {
        const statusKey = computeStepStatusKey(step)
        return (
          <li
            key={step.number}
            data-status-key={statusKey}
            style={statusStyle(statusKey)}
            className="step-item"
          >
            <TraceLine className="w-full">
              <StatusIcon value={statusKey} />
              <TraceTitle className="flex-1 whitespace-normal text-foreground wrap-anywhere">
                {step.name}
              </TraceTitle>
              <TraceDescription className="text-muted-foreground">
                {computeStepDurationText(step)}
              </TraceDescription>
            </TraceLine>
          </li>
        )
      })}
    </ol>
  )
}

interface JobRowProps {
  row: TimelineRow<Job>
  isRunCompleted: boolean
  isOnlyJob: boolean
}

function JobRow({ row, isRunCompleted, isOnlyJob }: JobRowProps) {
  const { job, waitedMs } = row
  const ref = useRef<HTMLDivElement>(null)
  // When a run is cancelled, GitHub doesn't send an event for its queued jobs, so their status
  // never changes to `Completed`.
  const isAbandoned = isRunCompleted && job.status !== 'Completed'
  const duration = useStore(uiStore, (s) =>
    isAbandoned ? `waited ${elapsed(waitedMs)}` : computeJobDurationText(job, s.nowMs),
  )
  const isSelected = useStore(uiStore, (s) => s.selectedJobId === job.id)
  const statusKey = resolveJobStatusKey(job)

  // Null until the user opens or closes the job. Until then, only a failed job is open. A run's
  // only job starts with `true`, so it stays open when a second job arrives.
  const [choice, setChoice] = useState<boolean | null>(isOnlyJob ? true : null)
  if (isSelected && choice !== true) setChoice(true)
  const isOpen = choice ?? (statusKey === 'Failure' || statusKey === 'TimedOut')

  useEffect(() => {
    if (!isSelected) return
    let isCancelled = false
    async function scroll() {
      // Waits for the animation that opens the step list. Until it ends, the list can be too short
      // to scroll to the job.
      // Base UI removes data-starting-style when the animation starts.
      do await new Promise(requestAnimationFrame)
      while (ref.current?.querySelector('[data-starting-style]'))
      const animations = ref.current?.getAnimations({ subtree: true }) ?? []
      await Promise.allSettled(animations.map((animation) => animation.finished))
      if (isCancelled) return
      ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
      uiStore.setState({ selectedJobId: null })
    }
    scroll()
    return () => {
      isCancelled = true
    }
  }, [isSelected])

  const line = (
    <TraceLine className="job-header w-full min-w-0 flex-1 gap-y-1.5 max-sm:flex-wrap">
      <StatusIcon value={statusKey} />
      <TraceTitle className="font-medium whitespace-normal text-foreground wrap-anywhere max-sm:flex-1 sm:w-52 sm:shrink-0">
        {job.name}
      </TraceTitle>
      <Bars {...row} />
      <TraceDescription className="text-right whitespace-nowrap text-muted-foreground sm:w-36">
        {duration}
      </TraceDescription>
    </TraceLine>
  )

  return (
    <div
      ref={ref}
      id={`job-${job.id}`}
      data-status-key={statusKey}
      style={statusStyle(statusKey)}
      className="job-row"
    >
      {job.steps.length === 0 ? (
        // The padding stands in for the chevron, so the bars of all jobs line up.
        <div className="flex py-1.5 pr-5">{line}</div>
      ) : (
        <TraceCollapsible open={isOpen} onOpenChange={setChoice}>
          <TraceCollapsibleTrigger className="w-full py-1.5">{line}</TraceCollapsibleTrigger>
          <TraceCollapsibleContent>
            <StepList steps={job.steps} />
          </TraceCollapsibleContent>
        </TraceCollapsible>
      )}
    </div>
  )
}

/** Shows a run's jobs as bars on one time axis. The user can open a job to see its steps. */
export function JobTimeline({ run, jobs }: { run: WorkflowRun; jobs: readonly Job[] }) {
  // A completed run's timeline doesn't depend on the clock, so it doesn't re-render every second.
  const nowMs = useStore(uiStore, (s) => (run.status === 'Completed' ? 0 : s.nowMs))
  const rows = computeTimeline(run, jobs, nowMs)
  if (rows.length === 0) return <p className="text-muted-foreground">No jobs yet</p>

  return (
    <>
      <p className="mb-2 text-xs text-muted-foreground">
        A dashed line shows how long a job waited to start.
      </p>
      <Trace className="gap-0">
        {rows.map((row) => (
          <JobRow
            key={row.job.id}
            row={row}
            isRunCompleted={run.status === 'Completed'}
            isOnlyJob={rows.length === 1}
          />
        ))}
      </Trace>
    </>
  )
}
