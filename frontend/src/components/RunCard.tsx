import { memo, useEffect, useState } from 'react'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card'
import { computeDurationText } from '@/lib/format/duration-text'
import { resolveStatusKey, statusKeyToHumanLabel, statusStyle } from '@/lib/format/status-key'
import { currentJobs, jobStats, runStore } from '@/lib/stores/runs'
import { uiStore } from '@/lib/stores/ui'
import type { WorkflowRun } from '@/lib/types/generated/WorkflowRun'
import { ProgressBar } from './ProgressBar'
import { RunPeek } from './RunPeek'
import { StatusIcon } from './StatusIcon'

const PEEK_DELAY_MS = 250

export interface RunCardProps {
  run: WorkflowRun
  /** Whether this is the one card in the tab order. The arrow keys reach the others. */
  isTabStop: boolean
}

export const RunCard = memo(function RunCard({ run, isTabStop }: RunCardProps) {
  const jobs = useStore(
    runStore,
    useShallow((s) => currentJobs(s, run.id)),
  )
  const duration = useStore(uiStore, (s) => computeDurationText(run, s.nowMs))
  const [isPeeking, setIsPeeking] = useState(false)

  const { completed, total, runnerSummary } = jobStats(jobs)
  const statusKey = resolveStatusKey(run)
  const source = run.branch ? `${run.repo}·${run.branch}` : run.repo

  function open() {
    setIsPeeking(false)
    uiStore.getState().openRun(run.id)
  }

  // The hover card tells the user to press Enter, but hovering doesn't focus the card's button, so
  // this listens on the window.
  useEffect(() => {
    if (!isPeeking) return
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target instanceof Element ? event.target : null
      // If a control has a visible focus ring, that control handles Enter.
      if (event.key !== 'Enter' || target?.matches(':focus-visible')) return
      event.preventDefault()
      setIsPeeking(false)
      uiStore.getState().openRun(run.id)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isPeeking, run.id])

  return (
    <HoverCard
      open={isPeeking}
      onOpenChange={(next, { reason }) => {
        // Keyboard focus doesn't open the hover card, because it would cover the board as the arrow
        // keys move between cards.
        const isHover =
          reason !== 'trigger-focus' &&
          window.matchMedia('(hover: hover) and (pointer: fine)').matches
        // If the user clicks just before the delay ends, the panel is already open, and the hover
        // card would cover it.
        const isPanelOpen = uiStore.getState().selectedRunId !== null
        setIsPeeking(next && isHover && !isPanelOpen)
      }}
    >
      <HoverCardTrigger
        delay={PEEK_DELAY_MS}
        closeDelay={0}
        render={
          <article
            data-run-id={run.id}
            data-status={run.status}
            style={statusStyle(statusKey)}
            className="run-card relative rounded-xl data-[status=InProgress]:animate-halo"
          />
        }
      >
        <button
          type="button"
          tabIndex={isTabStop ? 0 : -1}
          aria-label={`${run.displayTitle}, ${statusKeyToHumanLabel(statusKey)}, ${source}`}
          onClick={open}
          className="run-card-activate absolute inset-0 z-1 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-ring"
        />
        <Card
          size="sm"
          className="relative gap-2 before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-(--status-color) compact:[--card-spacing:--spacing(1.5)]"
        >
          <CardHeader className="compact:gap-y-0">
            <CardTitle className="run-card-name flex min-w-0 gap-2">
              <StatusIcon value={statusKey} />
              <span className="truncate">{run.displayTitle}</span>
            </CardTitle>
            <CardAction className="run-card-duration text-xs leading-5 text-muted-foreground tabular-nums">
              {duration}
            </CardAction>
            <CardDescription className="run-card-meta col-span-full truncate text-xs compact:hidden">
              {run.repo}
              {run.branch && (
                <>
                  {' '}
                  <span aria-hidden="true">·</span> {run.branch}
                </>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-1 compact:hidden">
            <ProgressBar completed={completed} total={total} />
            {runnerSummary !== null && (
              <div className="run-card-runner truncate font-mono text-xs text-muted-foreground">
                <span aria-hidden="true">⊞</span> {runnerSummary}
              </div>
            )}
          </CardContent>
        </Card>
      </HoverCardTrigger>
      <HoverCardContent
        side="right"
        align="start"
        className="hover-peek-popover"
        style={statusStyle(statusKey)}
      >
        <RunPeek run={run} />
      </HoverCardContent>
    </HoverCard>
  )
})
