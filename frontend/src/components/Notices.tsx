import { BellIcon, RefreshCwIcon, TriangleAlertIcon, XIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { connectionStore } from '@/lib/stores/connection'

/** Tells the user that the server rejected a config change and still uses the previous config. */
function ConfigErrorNotice({ reason }: { reason: string }) {
  return (
    // `Notices` announces this error in its live region. Alert's default role would announce it a
    // second time.
    <Alert role="note" variant="destructive">
      <TriangleAlertIcon />
      <AlertTitle>Config reload failed on server</AlertTitle>
      <AlertDescription className="wrap-anywhere">{reason}</AlertDescription>
      <AlertAction>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Dismiss"
          onClick={() => connectionStore.getState().dismissConfigReloadError()}
        >
          <XIcon />
        </Button>
      </AlertAction>
    </Alert>
  )
}

/**
 * Counts down to the page reload. `Notices` reloads the page, because the user can close this
 * countdown before it ends.
 */
function ReloadNotice({ reloadAt }: { reloadAt: number }) {
  const [openedAt] = useState(Date.now)
  const [now, setNow] = useState(openedAt)

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [])

  return (
    <Alert role="note" className="overflow-hidden">
      <RefreshCwIcon />
      <AlertTitle>A new build is available</AlertTitle>
      <AlertDescription>
        Refreshing in{' '}
        <span className="font-medium text-queued tabular-nums">
          {Math.ceil(Math.max(0, reloadAt - now) / 1000)}
        </span>
        s
      </AlertDescription>
      <div
        data-countdown-bar
        className="absolute inset-x-0 bottom-0 h-0.5 origin-left animate-drain bg-queued motion-reduce:hidden"
        style={{ animationDuration: `${reloadAt - openedAt}ms` }}
      />
      <AlertAction>
        <Button size="sm" onClick={() => connectionStore.getState().refreshNow()}>
          Refresh now
        </Button>
      </AlertAction>
    </Alert>
  )
}

/** Shows a button that opens the list of notices, if there are any. */
export function Notices() {
  const configError = useStore(connectionStore, (s) => s.configReloadError)
  const reloadAt = useStore(connectionStore, (s) => s.serverReloadAt)
  const count = Number(configError !== null) + Number(reloadAt !== null)

  const [isOpen, setIsOpen] = useState(false)
  if (isOpen && count === 0) setIsOpen(false)

  // Opens the list for a scheduled reload, because a page that reloads without warning looks broken.
  const [shownReloadAt, setShownReloadAt] = useState<number | null>(null)
  if (reloadAt !== shownReloadAt) {
    setShownReloadAt(reloadAt)
    setIsOpen(reloadAt !== null)
  }

  useEffect(() => {
    if (reloadAt === null) return
    const timer = setTimeout(
      () => connectionStore.getState().refreshNow(),
      Math.max(0, reloadAt - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [reloadAt])

  return (
    <>
      {/* Screen readers announce a change only if the region was already on the page. */}
      <p role="status" aria-label="Notices" className="sr-only">
        {configError !== null && <span>Config reload failed on server: {configError}. </span>}
        {reloadAt !== null && <span>A new build is available. The page will refresh shortly.</span>}
      </p>
      {count > 0 && (
        <Popover open={isOpen} onOpenChange={setIsOpen}>
          <PopoverTrigger
            render={
              <Button
                variant="ghost"
                size="sm"
                aria-label={count === 1 ? '1 notice' : `${count} notices`}
              />
            }
          >
            <BellIcon />
            <Badge variant={configError === null ? 'default' : 'destructive'}>{count}</Badge>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            aria-label="Notices"
            className="w-88 max-w-[calc(100vw-2rem)]"
            // The interaction type is empty when the list opens by itself. Moving focus then would
            // interrupt the user.
            initialFocus={(openType) => openType !== ''}
          >
            {configError !== null && <ConfigErrorNotice reason={configError} />}
            {/* The key restarts the countdown when another version arrives. */}
            {reloadAt !== null && <ReloadNotice key={reloadAt} reloadAt={reloadAt} />}
          </PopoverContent>
        </Popover>
      )}
    </>
  )
}
