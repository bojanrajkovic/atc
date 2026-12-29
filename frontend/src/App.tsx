import { MotionConfig } from 'motion/react'
import { useStore } from 'zustand'
import { AriaLiveRegion } from '@/components/AriaLiveRegion'
import { CommandPalette } from '@/components/CommandPalette'
import { DashboardSkeleton } from '@/components/DashboardSkeleton'
import { KanbanBoard } from '@/components/KanbanBoard'
import { LoginScreen } from '@/components/LoginScreen'
import { RunDialog } from '@/components/RunDialog'
import { RunnerBar } from '@/components/RunnerBar'
import { TopBar } from '@/components/TopBar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useConnection } from '@/hooks/use-connection'
import { useRunDeepLink } from '@/hooks/use-run-deep-link'
import { useShortcuts } from '@/hooks/use-shortcuts'
import { connectionStore } from '@/lib/stores/connection'
import { runStore } from '@/lib/stores/runs'

export function App() {
  useConnection()
  useRunDeepLink()
  useShortcuts()

  const signedOut = useStore(connectionStore, (s) => s.status === 'unauthenticated')
  const hasRuns = useStore(runStore, (s) => s.runs.size > 0)
  // Show the skeleton only during the first attempt. After a failure, the board shows
  // "Connecting…", because a skeleton would suggest that the data is about to appear.
  const isFirstAttempt = useStore(
    connectionStore,
    (s) => s.status !== 'connected' && s.reconnectAttempt === 0,
  )

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider>
        <AriaLiveRegion />
        {signedOut ? (
          <LoginScreen />
        ) : (
          <>
            <div className="flex h-dvh flex-col overflow-hidden">
              <TopBar />
              {isFirstAttempt && !hasRuns ? (
                <DashboardSkeleton />
              ) : (
                <>
                  <RunnerBar />
                  <main className="min-h-0 flex-1">
                    <KanbanBoard />
                  </main>
                </>
              )}
            </div>
            <CommandPalette />
            <RunDialog />
          </>
        )}
      </TooltipProvider>
    </MotionConfig>
  )
}
