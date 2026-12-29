import { TriangleAlertIcon, XIcon } from 'lucide-react'
import { useStore } from 'zustand'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { connectionStore } from '@/lib/stores/connection'

/**
 * Tells an operator that the server rejected a config change and still uses the previous config.
 * The store clears the error after a minute.
 */
export function ConfigReloadErrorBanner() {
  const reason = useStore(connectionStore, (s) => s.configReloadError)
  if (reason === null) return null

  return (
    <div className="px-4 pt-4">
      {/* Screen readers finish the current speech before they announce role="status". Alert's
          default role would interrupt it. */}
      <Alert
        role="status"
        aria-atomic="true"
        variant="destructive"
        className="animate-in fade-in-0 slide-in-from-top-2"
      >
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
    </div>
  )
}
