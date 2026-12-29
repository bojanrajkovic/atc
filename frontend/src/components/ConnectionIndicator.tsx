import { cn } from 'cn'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  connectionStore,
  type IndicatorState,
  indicatorDetail,
  indicatorState,
} from '@/lib/stores/connection'
import { uiStore } from '@/lib/stores/ui'

const DOT_COLOR: Record<IndicatorState, string> = {
  live: 'bg-success shadow-[0_0_6px_2px_var(--success)]',
  stale: 'bg-running',
  connecting: 'bg-queued',
  disconnected: 'bg-failed',
}

export function ConnectionIndicator() {
  const connection = useStore(
    connectionStore,
    useShallow(({ status, lastEventAt, serverGoingAway, reconnectAttempt }) => ({
      status,
      lastEventAt,
      serverGoingAway,
      reconnectAttempt,
    })),
  )
  const state = useStore(uiStore, (s) => indicatorState(connection, s.nowMs))
  const detail = useStore(uiStore, (s) => indicatorDetail(connection, s.nowMs))

  const dot = (
    <span className="relative flex size-3">
      {state === 'connecting' && (
        <span className="absolute size-full animate-ping rounded-full bg-queued opacity-75" />
      )}
      <span className={cn('size-full rounded-full', DOT_COLOR[state])} />
    </span>
  )

  return (
    <Tooltip>
      {state === 'disconnected' ? (
        <TooltipTrigger
          aria-label={detail}
          onClick={() => connectionStore.getState().requestReconnect()}
          className="cursor-pointer rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          {dot}
        </TooltipTrigger>
      ) : (
        <TooltipTrigger render={<span role="status" aria-label={detail} />}>{dot}</TooltipTrigger>
      )}
      <TooltipContent>{detail}</TooltipContent>
    </Tooltip>
  )
}
