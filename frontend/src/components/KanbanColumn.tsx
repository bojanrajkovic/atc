import { motion } from 'motion/react'
import { Badge } from '@/components/ui/badge'
import type { WorkflowRun } from '@/lib/types/generated/WorkflowRun'
import { COLUMN_CLASS, COLUMN_HEADER_CLASS, COLUMN_LIST_CLASS } from './dashboard-layout'
import { RunCard } from './RunCard'

export interface KanbanColumnProps {
  title: string
  headingId: string
  runs: readonly WorkflowRun[]
  tabStopRunId: bigint | null
}

export function KanbanColumn({ title, headingId, runs, tabStopRunId }: KanbanColumnProps) {
  return (
    <section aria-labelledby={headingId} className={COLUMN_CLASS}>
      <div data-column-header className={COLUMN_HEADER_CLASS}>
        <h2 id={headingId} className="text-sm font-medium">
          {title}
        </h2>
        <Badge variant="secondary" className="tabular-nums">
          {runs.length}
        </Badge>
      </div>
      {/* layoutScroll makes Motion add the scroll offset when it measures cards. */}
      <motion.ul layoutScroll className={COLUMN_LIST_CLASS}>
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
