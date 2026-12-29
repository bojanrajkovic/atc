import { motion } from 'motion/react'
import { useStore } from 'zustand'
import { useVisibleColumns } from '@/hooks/use-columns'
import { useRovingFocus } from '@/hooks/use-roving-focus'
import { connectionStore } from '@/lib/stores/connection'
import { uiStore } from '@/lib/stores/ui'
import { EmptyState } from './EmptyState'
import { KanbanColumn } from './KanbanColumn'
import { PoolFilterPill } from './PoolFilterPill'

export function KanbanBoard() {
  const columns = useVisibleColumns()
  const { tabStopRunId, boardProps } = useRovingFocus(columns)
  const filter = useStore(uiStore, (s) => s.activePoolFilter)
  const isConnected = useStore(connectionStore, (s) => s.status === 'connected')
  const seesNoRepos = useStore(connectionStore, (s) => s.identity?.repoCount === 0)

  // When a filter is on, the board stays visible so the user can clear the filter.
  if (filter === null && columns.every((runs) => runs.length === 0)) {
    if (!isConnected) {
      return (
        <p className="flex h-full items-center justify-center text-sm text-muted-foreground">
          Connecting…
        </p>
      )
    }
    if (seesNoRepos) {
      return (
        <EmptyState
          title="You're signed in, but no monitored repositories are visible to you."
          description="ATC shows a repository when it sends webhooks to ATC, has the auth app installed, and is one you can access."
        />
      )
    }
    return <EmptyState title="Watching for runs." />
  }

  const [queued, inProgress, completed] = columns
  return (
    <div className="flex h-full flex-col">
      {filter !== null && (
        <div className="px-4 pt-4">
          <PoolFilterPill filter={filter} />
        </div>
      )}
      {/* On a phone, the user swipes between columns, and the edge of the next one shows. Motion
          needs layoutScroll to add the scroll offset when it measures cards. */}
      <motion.div
        layoutScroll
        data-kanban-grid
        className="thin-scrollbar grid min-h-0 min-w-0 flex-1 gap-4 p-4 max-sm:snap-x max-sm:snap-mandatory max-sm:scroll-px-4 max-sm:auto-cols-[86%] max-sm:grid-flow-col max-sm:grid-rows-1 max-sm:overflow-x-auto sm:grid-cols-2 xl:grid-cols-3"
        {...boardProps}
      >
        <KanbanColumn
          title="Queued"
          headingId="kanban-col-queued"
          runs={queued}
          tabStopRunId={tabStopRunId}
        />
        <KanbanColumn
          title="In progress"
          headingId="kanban-col-in-progress"
          runs={inProgress}
          tabStopRunId={tabStopRunId}
        />
        <KanbanColumn
          title="Completed"
          headingId="kanban-col-completed"
          runs={completed}
          tabStopRunId={tabStopRunId}
        />
      </motion.div>
    </div>
  )
}
