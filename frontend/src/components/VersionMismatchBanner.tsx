import { RefreshCwIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { connectionStore } from '@/lib/stores/connection'

function Countdown({ reloadAt }: { reloadAt: number }) {
  const [startedAt] = useState(Date.now)
  const [now, setNow] = useState(startedAt)
  const remainingMs = Math.max(0, reloadAt - now)

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (remainingMs === 0) connectionStore.getState().refreshNow()
  }, [remainingMs])

  return (
    <>
      <AlertDescription>
        Refreshing in{' '}
        <span className="font-medium text-queued tabular-nums">
          {Math.ceil(remainingMs / 1000)}
        </span>
        s
      </AlertDescription>
      <div
        data-countdown-bar
        className="absolute inset-x-0 bottom-0 h-0.5 origin-left animate-drain bg-queued motion-reduce:hidden"
        style={{ animationDuration: `${reloadAt - startedAt}ms` }}
      />
    </>
  )
}

/** Counts down to a page reload after the server changes version. */
export function VersionMismatchBanner() {
  const reloadAt = useStore(connectionStore, (s) => s.serverReloadAt)
  if (reloadAt === null) return null

  return (
    <div className="px-4 pt-4">
      <Alert role="status" className="animate-in overflow-hidden fade-in-0 slide-in-from-top-2">
        <RefreshCwIcon />
        <AlertTitle>A new build is available</AlertTitle>
        {/* Screen readers would announce every second of the countdown, so they read this text
            instead. */}
        <span className="sr-only">The page will refresh shortly.</span>
        <div aria-hidden="true">
          {/* The key restarts the countdown when another version arrives. */}
          <Countdown key={reloadAt} reloadAt={reloadAt} />
        </div>
        <AlertAction>
          <Button size="sm" onClick={() => connectionStore.getState().refreshNow()}>
            Refresh now
          </Button>
        </AlertAction>
      </Alert>
    </div>
  )
}
