import type { StatusKey } from '@/lib/format/status-key'

// Each status has its own symbol as well as a color, so color never carries the meaning alone.
const SYMBOLS: Record<StatusKey, { symbol: string; label: string }> = {
  Queued: { symbol: '◐', label: 'Queued' },
  InProgress: { symbol: '▶', label: 'In Progress' },
  Success: { symbol: '✓', label: 'Success' },
  Failure: { symbol: '✗', label: 'Failure' },
  Cancelled: { symbol: '⊘', label: 'Cancelled' },
  TimedOut: { symbol: '⏱', label: 'Timed Out' },
  ActionRequired: { symbol: '⚠', label: 'Action Required' },
  StartupFailure: { symbol: '⚡', label: 'Startup Failure' },
  Stale: { symbol: '○', label: 'Stale' },
  Neutral: { symbol: '○', label: 'Neutral' },
  Skipped: { symbol: '○', label: 'Skipped' },
}

/** A status symbol in the color of the nearest `--status-color`. See `statusStyle`. */
export function StatusIcon({ value }: { value: StatusKey }) {
  const { symbol, label } = SYMBOLS[value]
  return (
    <span className="status-icon inline-flex w-4 shrink-0 justify-center text-(--status-color)">
      <span aria-hidden="true">{symbol}</span>
      <span className="sr-only">{label}</span>
    </span>
  )
}
