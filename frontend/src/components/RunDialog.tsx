import { ArrowUpRightIcon, XIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { computeDurationText } from '@/lib/format/duration-text'
import { summarizeRunners } from '@/lib/format/runners'
import { resolveStatusKey, statusKeyToHumanLabel, statusStyle } from '@/lib/format/status-key'
import { formatTimestamp } from '@/lib/format/timestamp'
import { findCardButton } from '@/lib/roving/find-card'
import { connectionStore } from '@/lib/stores/connection'
import { currentJobs, runStore } from '@/lib/stores/runs'
import { uiStore } from '@/lib/stores/ui'
import type { WorkflowRun } from '@/lib/types/generated/WorkflowRun'
import { JobTimeline } from './JobTimeline'
import { StatusIcon } from './StatusIcon'

function RunDetails({ run }: { run: WorkflowRun }) {
  const jobs = useStore(
    runStore,
    useShallow((s) => currentJobs(s, run.id)),
  )
  const duration = useStore(uiStore, (s) => computeDurationText(run, s.nowMs))
  const statusKey = resolveStatusKey(run)

  const fields = [
    ['Commit', run.headSha.slice(0, 7)],
    ['Event', run.event],
    ['Triggered by', run.commitMessage?.split('\n')[0]],
    ['Started', run.runStartedAt === null ? null : formatTimestamp(run.runStartedAt)],
    ['Duration', duration],
    ['Runner', summarizeRunners(jobs)],
  ]

  return (
    <>
      <DialogHeader className="run-header flex-row items-start gap-4 p-4">
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
          <Badge
            variant="outline"
            data-status-key={statusKey}
            style={statusStyle(statusKey)}
            className="text-(--status-color)"
          >
            <StatusIcon value={statusKey} />
            <span aria-hidden="true">{statusKeyToHumanLabel(statusKey)}</span>
          </Badge>
          <DialogTitle className="text-lg leading-snug wrap-anywhere">
            {run.displayTitle}
          </DialogTitle>
        </div>
        <a
          href={run.htmlUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          Go to run
          <ArrowUpRightIcon data-icon="inline-end" />
        </a>
        <DialogClose
          render={<Button variant="ghost" size="icon-sm" aria-label="Close run details" />}
        >
          <XIcon />
        </DialogClose>
      </DialogHeader>
      <dl className="meta-grid grid grid-cols-2 gap-4 border-t p-4 sm:grid-cols-3">
        {fields.map(([label, value]) => (
          <div key={label} className="flex min-w-0 flex-col gap-0.5">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="tabular-nums wrap-anywhere">{value || '—'}</dd>
          </div>
        ))}
      </dl>
      <div className="job-timeline thin-scrollbar min-h-0 flex-1 overflow-y-auto border-t p-4">
        <JobTimeline run={run} jobs={jobs} />
      </div>
    </>
  )
}

export function RunDialog() {
  const selectedRunId = useStore(uiStore, (s) => s.selectedRunId)
  const run = useStore(runStore, (s) =>
    selectedRunId === null ? undefined : s.runs.get(selectedRunId),
  )

  // Keeps the last run on screen while the dialog fades out.
  const [shownRun, setShownRun] = useState(run)
  if (run !== undefined && run !== shownRun) setShownRun(run)

  // Closes the dialog when its run disappears. The store is empty until the snapshot loads, so this
  // waits for the `connected` status.
  const isConnected = useStore(connectionStore, (s) => s.status === 'connected')
  const isMissing = isConnected && selectedRunId !== null && run === undefined
  useEffect(() => {
    if (isMissing) uiStore.setState({ selectedRunId: null })
  }, [isMissing])

  return (
    <Dialog
      open={run !== undefined}
      onOpenChange={(open) => {
        if (!open) uiStore.setState({ selectedRunId: null })
      }}
    >
      <DialogContent
        showCloseButton={false}
        // The top edge is fixed, so the dialog grows only downward when the user opens a job.
        className="run-dialog top-4 flex max-h-[calc(100dvh-2rem)] translate-y-0 flex-col gap-0 p-0 sm:top-[8dvh] sm:max-h-[84dvh] sm:max-w-4xl"
        finalFocus={() => findCardButton(shownRun?.id ?? null)}
      >
        {shownRun !== undefined && <RunDetails run={shownRun} />}
      </DialogContent>
    </Dialog>
  )
}
