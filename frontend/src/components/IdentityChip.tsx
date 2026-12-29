import { useEffect, useRef } from 'react'
import { useStore } from 'zustand'
import { Button } from '@/components/ui/button'
import { AUTH_PROBE_TIMEOUT_MS } from '@/lib/connection'
import { connectionStore, type Identity } from '@/lib/stores/connection'

async function loadIdentity(): Promise<void> {
  // This runs once per page load. If the request fails, the name stays hidden until the next load.
  const response = await fetch('/v1/auth/me', {
    signal: AbortSignal.timeout(AUTH_PROBE_TIMEOUT_MS),
  }).catch(() => null)
  // With login off, the route doesn't exist and returns 404.
  if (!response?.ok) return
  const identity: Identity | null = await response.json().catch(() => null)
  // A 401 can sign the user out while this request is in flight.
  if (identity !== null && connectionStore.getState().status !== 'unauthenticated') {
    connectionStore.setState({ identity })
  }
}

async function logOut(): Promise<void> {
  await fetch('/v1/auth/github/logout', { method: 'POST' }).catch(() => {})
  window.location.href = '/'
}

/** Shows the signed-in user's name and a logout button. */
export function IdentityChip() {
  const identity = useStore(connectionStore, (s) => s.identity)
  const isConnected = useStore(connectionStore, (s) => s.status === 'connected')
  const hasLoaded = useRef(false)

  useEffect(() => {
    if (!isConnected || hasLoaded.current) return
    hasLoaded.current = true
    loadIdentity()
  }, [isConnected])

  if (identity === null) return null
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <span>{identity.login}</span>
      <Button size="xs" variant="ghost" onClick={logOut}>
        Log out
      </Button>
    </div>
  )
}
