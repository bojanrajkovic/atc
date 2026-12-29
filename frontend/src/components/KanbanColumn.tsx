import { motion } from 'motion/react'
import { Badge } from '@/components/ui/badge'
import type { WorkflowRun } from '@/lib/types/generated/WorkflowRun'
import { RunCard } from './RunCard'

export interface KanbanColumnProps {
  title: string
  headingId: string
  runs: readonly WorkflowRun[]
  tabStopRunId: bigint | null
}

export function KanbanColumn({ title, headingId, runs, tabStopRunId }: KanbanColumnProps) {
  return (
    <section
      aria-labelledby={headingId}
      className="flex min-h-0 min-w-0 flex-col rounded-xl sm:bg-muted/40"
    >
      <div
        data-column-header
        className="sticky top-0 z-10 flex items-center justify-between bg-background px-3 py-2 sm:bg-transparent"
      >
        <h2 id={headingId} className="text-sm font-medium">
          {title}
        </h2>
        <Badge variant="secondary" className="tabular-nums">
          {runs.length}
        </Badge>
      </div>
      {/* layoutScroll makes Motion add the scroll offset when it measures cards. */}
      <motion.ul
        layoutScroll
        className="thin-scrollbar flex flex-col gap-2 p-1 sm:min-h-0 sm:overflow-y-auto sm:px-2 sm:pb-2"
      >
        {runs.map((run) => (
          // A shared layoutId makes a card slide to its new column when its run's status changes.
          <motion.li
            key={run.id}
            layout="position"
            layoutId={run.id.toString()}
            layoutDependency={runs}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          >
            <RunCard run={run} isTabStop={run.id === tabStopRunId} />
          </motion.li>
        ))}
      </motion.ul>
    </section>
  )
}
