import { createStore } from 'zustand/vanilla'
import type { WhoamiResponse as Identity } from '@/lib/types/generated/WhoamiResponse'

export type ConnectionStatus =
  'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'unauthenticated'

export type AuthReason = 'auth_required' | 'stale_authorization'
export type { Identity }

const STALE_THRESHOLD_MS = 30_000
const VERSION_MISMATCH_COUNTDOWN_MS = 30_000
const CONFIG_RELOAD_ERROR_AUTO_DISMISS_MS = 60_000

export interface ConnectionState {
  readonly status: ConnectionStatus
  readonly lastEventAt: number | null
  readonly reconnectAttempt: number
  /** `requestReconnect` increments this counter, and `useConnection` reconnects when it changes. */
  readonly reconnectRequested: number
  /** Why the server rejected this session. The login screen reads it. */
  readonly authReason: AuthReason | null
  /** The signed-in user. Null until the first connect, and always null when auth is off. */
  readonly identity: Identity | null
  /** The server version this page loaded with: the first one the server reported. */
  readonly serverVersionReference: string | null
  readonly serverVersionMismatch: string | null
  readonly serverReloadAt: number | null
  /** True after the server announces a shutdown. The next successful connection clears it. */
  readonly serverGoingAway: boolean
  readonly goingAwayReason: string | null
  readonly configReloadError: string | null

  recordEvent(): void
  requestReconnect(): void
  enterUnauthenticated(reason: AuthReason): void
  /** Reconnects after the user signs in again. */
  retry(): void
  /**
   * Starts a 30-second countdown to a page reload when the server's version changes. Seeing the
   * same new version again doesn't restart the countdown, but a third version does. Returning to the
   * original version doesn't cancel it.
   */
  observeServerVersion(version: string): void
  markGoingAway(reason: string): void
  refreshNow(): void
  /** Shows an error for 60 seconds. A new error replaces the current one and restarts the timer. */
  markConfigReloadError(reason: string): void
  dismissConfigReloadError(): void
}

export const connectionStore = createStore<ConnectionState>()((set, get) => {
  let configReloadErrorTimer: ReturnType<typeof setTimeout> | undefined

  return {
    status: 'disconnected',
    lastEventAt: null,
    reconnectAttempt: 0,
    reconnectRequested: 0,
    authReason: null,
    identity: null,
    serverVersionReference: null,
    serverVersionMismatch: null,
    serverReloadAt: null,
    serverGoingAway: false,
    goingAwayReason: null,
    configReloadError: null,

    recordEvent: () => set({ lastEventAt: Date.now() }),
    requestReconnect: () =>
      set(({ reconnectRequested }) => ({ reconnectRequested: reconnectRequested + 1 })),
    enterUnauthenticated: (authReason) =>
      set({ status: 'unauthenticated', authReason, identity: null }),
    retry: () => {
      set({ authReason: null })
      get().requestReconnect()
    },
    observeServerVersion: (version) => {
      const { serverVersionReference, serverVersionMismatch } = get()
      if (serverVersionReference === null) {
        set({ serverVersionReference: version })
      } else if (version !== serverVersionReference && version !== serverVersionMismatch) {
        set({
          serverVersionMismatch: version,
          serverReloadAt: Date.now() + VERSION_MISMATCH_COUNTDOWN_MS,
        })
      }
    },
    markGoingAway: (goingAwayReason) => set({ serverGoingAway: true, goingAwayReason }),
    refreshNow: () => window.location.reload(),
    markConfigReloadError: (configReloadError) => {
      clearTimeout(configReloadErrorTimer)
      configReloadErrorTimer = setTimeout(
        () => set({ configReloadError: null }),
        CONFIG_RELOAD_ERROR_AUTO_DISMISS_MS,
      )
      set({ configReloadError })
    },
    dismissConfigReloadError: () => {
      clearTimeout(configReloadErrorTimer)
      set({ configReloadError: null })
    },
  }
})

export type IndicatorState = 'live' | 'stale' | 'connecting' | 'disconnected'

/** Summarizes the connection for the indicator in the top bar. Stale means 30 s without an event. */
export function indicatorState(
  { status, lastEventAt }: Pick<ConnectionState, 'status' | 'lastEventAt'>,
  nowMs: number,
): IndicatorState {
  switch (status) {
    case 'connected':
      return lastEventAt !== null && nowMs - lastEventAt > STALE_THRESHOLD_MS ? 'stale' : 'live'
    case 'connecting':
    case 'reconnecting':
      return 'connecting'
    case 'disconnected':
    case 'unauthenticated':
      return 'disconnected'
    default:
      throw new Error(`unhandled connection status: ${status satisfies never}`)
  }
}

/** Builds the text for the indicator's tooltip and accessible name. */
export function indicatorDetail(
  state: Pick<ConnectionState, 'status' | 'lastEventAt' | 'serverGoingAway' | 'reconnectAttempt'>,
  nowMs: number,
): string {
  const indicator = indicatorState(state, nowMs)
  switch (indicator) {
    case 'live':
      return 'Connected'
    case 'stale':
      return `No events for ${Math.round((nowMs - (state.lastEventAt ?? nowMs)) / 1000)}s`
    case 'connecting':
      if (state.serverGoingAway) return 'Server restarting — reconnecting…'
      return state.reconnectAttempt > 0
        ? `Reconnecting (attempt ${state.reconnectAttempt})...`
        : 'Connecting...'
    case 'disconnected':
      return 'Disconnected — click to reconnect'
    default:
      throw new Error(`unhandled indicator state: ${indicator satisfies never}`)
  }
}
