import { MotionConfig } from 'motion/react'
import { useStore } from 'zustand'
import { AriaLiveRegion } from '@/components/AriaLiveRegion'
import { CommandPalette } from '@/components/CommandPalette'
import { ConfigReloadErrorBanner } from '@/components/ConfigReloadErrorBanner'
import { KanbanBoard } from '@/components/KanbanBoard'
import { LoginScreen } from '@/components/LoginScreen'
import { RunDetailPanel } from '@/components/RunDetailPanel'
import { RunnerBar } from '@/components/RunnerBar'
import { TopBar } from '@/components/TopBar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { VersionMismatchBanner } from '@/components/VersionMismatchBanner'
import { useConnection } from '@/hooks/use-connection'
import { useRunDeepLink } from '@/hooks/use-run-deep-link'
import { useShortcuts } from '@/hooks/use-shortcuts'
import { connectionStore } from '@/lib/stores/connection'

export function App() {
  useConnection()
  useRunDeepLink()
  useShortcuts()

  const signedOut = useStore(connectionStore, (s) => s.status === 'unauthenticated')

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
              <RunnerBar />
              <ConfigReloadErrorBanner />
              <VersionMismatchBanner />
              <main className="min-h-0 flex-1">
                <KanbanBoard />
              </main>
            </div>
            <CommandPalette />
            <RunDetailPanel />
          </>
        )}
      </TooltipProvider>
    </MotionConfig>
  )
}
