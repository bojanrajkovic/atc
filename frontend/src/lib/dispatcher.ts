import { connectionStore } from '@/lib/stores/connection'
import { runStore } from '@/lib/stores/runs'
import type { CommittedEvent } from '@/lib/types/generated/CommittedEvent'
import type { WebhookEvent } from '@/lib/types/generated/WebhookEvent'
import type { WireFrame } from '@/lib/types/generated/WireFrame'

/**
 * Tracks event types that have already triggered a console.warn so that a
 * long stream of the same unknown type does not spam the console.
 */
const warnedUnknownTypes = new Set<string>()

/**
 * Returns whether this build can apply an event, and logs one warning per unknown type. A newer
 * server can send a type that this build doesn't know, and throwing would discard the whole batch.
 */
function isKnownEvent(event: WebhookEvent): boolean {
  switch (event.type) {
    case 'Run':
    case 'Job':
      return true
    default: {
      const { type } = event as { type: string }
      if (!warnedUnknownTypes.has(type)) {
        warnedUnknownTypes.add(type)
        // biome-ignore lint/suspicious/noConsole: operator-visible warning, not debugging output
        console.warn(
          `EventDispatcher: unknown event type "${type}" — skipping (future occurrences of this type will be silenced)`,
        )
      }
      return false
    }
  }
}

class EventDispatcher {
  private buffer: CommittedEvent[] = []
  private rafId: number | null = null
  private onFlushCb: ((events: ReadonlyArray<CommittedEvent>) => void) | null = null

  /**
   * Route an incoming wire frame.
   *
   * Committed frames go into `buffer`, which is flushed once per animation frame, so a burst of
   * webhook events causes a single store update. ConfigUpdate / ConfigReloadError frames are
   * out-of-band (low volume, no per-frame batching needed) — they bypass RAF and apply immediately.
   *
   * Accepts either a `WireFrame` (the production wire shape) or a bare
   * `CommittedEvent` (a legacy shorthand used by tests and by the E2E
   * `sendWS` bridge). A bare `CommittedEvent` is auto-wrapped as
   * `{ kind: 'Committed', ...committedEvent }` so the two callers share one
   * entry point.
   */
  dispatch(frameOrCommitted: WireFrame | CommittedEvent): void {
    const frame: WireFrame =
      'kind' in frameOrCommitted
        ? frameOrCommitted
        : { kind: 'Committed', seq: frameOrCommitted.seq, event: frameOrCommitted.event }

    switch (frame.kind) {
      case 'Committed': {
        // Extract the inner CommittedEvent shape. Serde's internally-tagged
        // representation flattens the variant's tuple-payload into the same
        // object as the kind discriminator, so `frame` carries `seq` and
        // `event` directly.
        const committedEvent: CommittedEvent = { seq: frame.seq, event: frame.event }
        this.buffer.push(committedEvent)
        if (this.rafId === null) {
          this.rafId = requestAnimationFrame(() => this.processBuffer())
        }
        break
      }
      case 'ConfigUpdate':
        runStore.getState().applyConfigUpdate(frame.runnerPoolCapacities)
        break
      case 'ConfigReloadError':
        connectionStore.getState().markConfigReloadError(frame.reason)
        break
      case 'ServerHello':
        // Apply immediately — version-mismatch detection is snapshot-
        // independent, and the first ServerHello must set the session
        // reference before any subsequent committed event fires.
        connectionStore.getState().observeServerVersion(frame.version)
        break
      case 'GoingAway':
        // Apply immediately — the going-away flag must be visible to the
        // indicator before the WS close arrives. Informational metadata only.
        connectionStore.getState().markGoingAway(frame.reason)
        break
      default: {
        // Unknown outer kind from a newer backend. Warn once per kind so a
        // sustained rolling-deploy mismatch does not spam the console.
        const unknownKind = (frame as { kind: string }).kind
        if (!warnedUnknownTypes.has(`kind:${unknownKind}`)) {
          warnedUnknownTypes.add(`kind:${unknownKind}`)
          // biome-ignore lint/suspicious/noConsole: operator-visible warning, not debugging output
          console.warn(
            `EventDispatcher.dispatch: unknown frame kind "${unknownKind}" — skipping (future occurrences of this kind will be silenced)`,
          )
        }
      }
    }
  }

  /** Process buffer synchronously. Used in tests and connection.ts to bypass RAF.
   *  Cancels any pending RAF before draining so that dispatch(); flush() produces
   *  exactly one non-empty callback rather than a real call followed by a phantom
   *  empty-array RAF callback. */
  flush(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    this.processBuffer()
  }

  /** Drain buffer and cancel pending RAF. Call before loading a new snapshot. */
  clear(): void {
    this.buffer = []
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
  }

  /**
   * Set a post-flush callback that is invoked with the flushed event list after
   * stores have been mutated. Only invoked when events.length > 0 (empty drains
   * do not invoke the callback). Pass null to detach the callback (reconnect
   * sequences use this to suppress announcements during snapshot + buffered-replay
   * drain).
   *
   * Idempotent: calling setOnFlush twice replaces the prior callback.
   */
  setOnFlush(cb: ((events: ReadonlyArray<CommittedEvent>) => void) | null): void {
    this.onFlushCb = cb
  }

  /** Read-only getter exposing current buffer length. Used by E2E harness
   *  (sendWSBatch / sendWSBatchPaced synchronization fence:
   *  waitForFunction(() => bufferLength === 0)). */
  get bufferLength(): number {
    return this.buffer.length
  }

  private processBuffer(): void {
    this.rafId = null
    const events = this.buffer
    this.buffer = []
    runStore.getState().applyEvents(events.map(({ event }) => event).filter(isKnownEvent))

    // Invoke post-flush callback only when there were actual events to process.
    if (events.length > 0 && this.onFlushCb !== null) {
      this.onFlushCb(events)
    }
  }
}

export const eventDispatcher = new EventDispatcher()
