import {
  BanIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleIcon,
  CircleXIcon,
  ClockIcon,
  LoaderCircleIcon,
  type LucideIcon,
  SkipForwardIcon,
  TimerOffIcon,
  TriangleAlertIcon,
  ZapOffIcon,
} from 'lucide-react'
import { type StatusKey, statusKeyToHumanLabel } from '@/lib/format/status-key'

// Each status has its own icon as well as a color, so users can read the status without seeing the
// color.
const ICONS: Record<StatusKey, LucideIcon> = {
  Queued: ClockIcon,
  InProgress: LoaderCircleIcon,
  Success: CircleCheckIcon,
  Failure: CircleXIcon,
  Cancelled: BanIcon,
  TimedOut: TimerOffIcon,
  ActionRequired: TriangleAlertIcon,
  StartupFailure: ZapOffIcon,
  Stale: CircleDashedIcon,
  Neutral: CircleIcon,
  Skipped: SkipForwardIcon,
}

/** Renders a status icon in the color that the nearest `--status-color` sets. See `statusStyle`. */
export function StatusIcon({ value }: { value: StatusKey }) {
  const Icon = ICONS[value]
  return (
    // The span is as tall as a line of text, so the icon lines up with the first line of a title
    // that wraps.
    <span className="status-icon inline-flex h-lh shrink-0 items-center text-(--status-color)">
      <Icon aria-hidden="true" className="size-[1.15em]" />
      <span className="sr-only">{statusKeyToHumanLabel(value)}</span>
    </span>
  )
}
