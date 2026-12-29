import { type MouseEvent, useEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { type AuthReason, connectionStore } from '@/lib/stores/connection'
import { Logo } from './Logo'

const POPUP_POLL_MS = 500
const MESSAGE_GRACE_MS = 1000

function loginHref(): string {
  const returnTo = window.location.pathname + window.location.search
  return `/v1/auth/github/login?return_to=${encodeURIComponent(returnTo)}`
}

function openLoginPopup(): Window | null {
  try {
    return window.open('/v1/auth/github/login?popup=1', 'atc-auth', 'popup,width=640,height=760')
  } catch {
    // A sandboxed iframe can throw instead of returning null.
    return null
  }
}

/**
 * Signs in through a popup. Returns a function that cancels the attempt.
 *
 * See "Signing in" in docs/architecture/frontend-app.md for the reasons behind each step.
 */
function signInWithPopup(reason: AuthReason): () => void {
  const popup = openLoginPopup()
  if (popup === null) {
    if (reason === 'stale_authorization') window.location.href = loginHref()
    return () => {}
  }

  const channel = new BroadcastChannel('atc-auth')
  let graceTimer: ReturnType<typeof setTimeout> | undefined

  const pollTimer = setInterval(() => {
    if (!popup.closed) return
    clearInterval(pollTimer)
    // The popup closes right after it sends its message, which can arrive a moment later.
    graceTimer = setTimeout(cancel, MESSAGE_GRACE_MS)
  }, POPUP_POLL_MS)

  function cancel() {
    clearInterval(pollTimer)
    clearTimeout(graceTimer)
    channel.close()
    if (!popup?.closed) popup?.close()
  }

  channel.onmessage = ({ data }) => {
    if (data !== 'session-refreshed') return
    cancel()
    connectionStore.getState().retry()
  }

  return cancel
}

export function LoginScreen() {
  const reason = useStore(connectionStore, (s) => s.authReason)
  const cancelPopup = useRef(() => {})

  // This address is for "copy link" and middle-click. A normal click computes the address again.
  const [href, setHref] = useState(loginHref)
  useEffect(() => {
    const onPopState = () => setHref(loginHref())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (reason === null) return
    let isCancelled = false
    // Strict Mode runs this effect twice in development. The first run is cancelled before its
    // microtask, so only one popup opens.
    queueMicrotask(() => {
      if (!isCancelled) cancelPopup.current = signInWithPopup(reason)
    })
    return () => {
      isCancelled = true
      cancelPopup.current()
    }
  }, [reason])

  function logIn(event: MouseEvent) {
    event.preventDefault()
    // The server keeps one login flow per browser, so cancel an open popup before starting another
    // login.
    cancelPopup.current()
    window.location.href = loginHref()
  }

  return (
    <main className="flex h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="justify-items-center text-center">
          <Logo />
          <CardTitle>Sign in to ATC</CardTitle>
          <CardDescription>
            Sign in with GitHub to see the workflow runs you're authorized to monitor.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <a
            href={href}
            onClick={logIn}
            className={buttonVariants({ size: 'lg', className: 'w-full' })}
          >
            Sign in with GitHub
          </a>
        </CardContent>
      </Card>
    </main>
  )
}
