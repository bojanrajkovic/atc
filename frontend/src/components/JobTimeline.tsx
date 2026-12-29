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

/** Places a bar, and keeps a very short one visible and inside the track. */
const place = ({ left, width }: TimelineSpan) => ({
  left: `min(${left}%, 100% - 3px)`,
  width: `max(${width}%, 3px)`,
})

function Bars({ waiting, waitedMs, running }: TimelineRow<Job>) {
  const waited = running === null ? undefined : `waited ${elapsed(waitedMs)}`
  return (
    <span
      title={waited}
      className="job-bars relative h-2 min-w-0 flex-1 rounded-full bg-muted/60 max-sm:order-last max-sm:basis-full"
    >
      {/* A job that's still waiting says so in its duration. */}
      <span className="sr-only">{waited}</span>
      <span
        className="absolute top-1/2 border-t-2 border-dashed border-queued"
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

function JobRow({ row, isOnlyJob }: { row: TimelineRow<Job>; isOnlyJob: boolean }) {
  const { job } = row
  const ref = useRef<HTMLDivElement>(null)
  const duration = useStore(uiStore, (s) => computeJobDurationText(job, s.nowMs))
  const isSelected = useStore(uiStore, (s) => s.selectedJobId === job.id)
  const statusKey = resolveJobStatusKey(job)

  // Null until the user opens or closes the job, or picks it in the command palette.
  const [choice, setChoice] = useState<boolean | null>(null)
  if (isSelected && choice !== true) setChoice(true)
  const isOpen = choice ?? (isOnlyJob || statusKey === 'Failure' || statusKey === 'TimedOut')

  useEffect(() => {
    if (!isSelected) return
    // Waits a frame, so the dialog has its final layout.
    const frame = requestAnimationFrame(() => {
      ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
      uiStore.setState({ selectedJobId: null })
    })
    return () => cancelAnimationFrame(frame)
  }, [isSelected])

  const line = (
    <TraceLine className="job-header w-full min-w-0 flex-1 gap-y-1.5 max-sm:flex-wrap">
      <StatusIcon value={statusKey} />
      <TraceTitle
        title={job.name}
        className="font-medium text-foreground max-sm:flex-1 sm:w-52 sm:shrink-0"
      >
        {job.name}
      </TraceTitle>
      <Bars {...row} />
      <TraceDescription className="text-right text-muted-foreground sm:w-24">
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

/** Shows a run's jobs as bars on one time axis. Each job opens to show its steps. */
export function JobTimeline({ run, jobs }: { run: WorkflowRun; jobs: readonly Job[] }) {
  // A completed run's timeline doesn't depend on the clock, so it doesn't re-render every second.
  const nowMs = useStore(uiStore, (s) => (run.status === 'Completed' ? 0 : s.nowMs))
  const rows = computeTimeline(run, jobs, nowMs)
  if (rows.length === 0) return <p className="text-muted-foreground">No jobs yet</p>

  return (
    <>
      <p className="mb-2 text-xs text-muted-foreground">
        A dashed line is time spent waiting for a runner.
      </p>
      <Trace className="gap-0">
        {rows.map((row) => (
          <JobRow key={row.job.id} row={row} isOnlyJob={rows.length === 1} />
        ))}
      </Trace>
    </>
  )
}
