import { useStore } from 'zustand'
import { liveRegion } from '@/lib/aria/live-region'

export function AriaLiveRegion() {
  const { message, busy } = useStore(liveRegion.store)
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-busy={busy}
      aria-label="Workflow run updates"
      className="sr-only"
    >
      {message}
    </div>
  )
}
