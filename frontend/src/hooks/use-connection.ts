import { useEffect } from 'react'
import { ConnectionManager } from '@/lib/connection'
import { connectionStore } from '@/lib/stores/connection'

/** Keeps the app connected to the server while the component is mounted. */
export function useConnection(): void {
  useEffect(() => {
    const manager = new ConnectionManager(window.location.origin)
    // The manager retries a failed first attempt, so ignore the error here.
    manager.connect().catch(() => {})

    const unsubscribe = connectionStore.subscribe((state, previous) => {
      if (state.reconnectRequested !== previous.reconnectRequested) manager.reconnect()
    })

    return () => {
      unsubscribe()
      manager.destroy()
    }
  }, [])
}
