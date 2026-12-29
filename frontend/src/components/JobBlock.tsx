import { useEffect, useRef } from 'react'
import { useStore } from 'zustand'
import { computeJobDurationText } from '@/lib/format/duration-text'
import { resolveJobStatusKey, statusStyle } from '@/lib/format/status-key'
import { computeStepDurationText, computeStepStatusKey } from '@/lib/format/step-helpers'
import { uiStore } from '@/lib/stores/ui'
import type { Job } from '@/lib/types/generated/Job'
import { StatusIcon } from './StatusIcon'

/** Shows a job and its steps in the detail panel. */
export function JobBlock({ job }: { job: Job }) {
  const ref = useRef<HTMLElement>(null)
  const duration = useStore(uiStore, (s) => computeJobDurationText(job, s.nowMs))
  const isSelected = useStore(uiStore, (s) => s.selectedJobId === job.id)
  const statusKey = resolveJobStatusKey(job)

  useEffect(() => {
    if (!isSelected) return
    // Waits a frame, so the panel has its final layout.
    const frame = requestAnimationFrame(() => {
      ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
      uiStore.setState({ selectedJobId: null })
    })
    return () => cancelAnimationFrame(frame)
  }, [isSelected])

  return (
    <section
      ref={ref}
      id={`job-${job.id}`}
      data-status-key={statusKey}
      style={statusStyle(statusKey)}
      className="job-block flex flex-col gap-2 border-t px-4 py-3"
    >
      <h3 className="job-header flex items-center gap-2 font-medium">
        <StatusIcon value={statusKey} />
        <span className="min-w-0 flex-1 wrap-anywhere">{job.name}</span>
        <span className="font-normal text-muted-foreground tabular-nums">{duration}</span>
      </h3>
      {job.steps.length > 0 && (
        <ol className="step-list ml-1.5 border-l pl-4">
          {job.steps.map((step) => {
            const stepStatusKey = computeStepStatusKey(step)
            return (
              <li
                key={step.number}
                data-status-key={stepStatusKey}
                style={statusStyle(stepStatusKey)}
                className="step-item flex items-center gap-2 py-1"
              >
                <StatusIcon value={stepStatusKey} />
                <span className="min-w-0 flex-1 wrap-anywhere">{step.name}</span>
                <span className="text-muted-foreground tabular-nums">
                  {computeStepDurationText(step)}
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
