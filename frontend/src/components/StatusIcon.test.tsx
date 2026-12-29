import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { StatusKey } from '@/lib/format/status-key'
import { StatusIcon } from './StatusIcon'

const EXPECTED: Record<StatusKey, [symbol: string, label: string]> = {
  Queued: ['◐', 'Queued'],
  InProgress: ['▶', 'In Progress'],
  Success: ['✓', 'Success'],
  Failure: ['✗', 'Failure'],
  Cancelled: ['⊘', 'Cancelled'],
  TimedOut: ['⏱', 'Timed Out'],
  ActionRequired: ['⚠', 'Action Required'],
  StartupFailure: ['⚡', 'Startup Failure'],
  Stale: ['○', 'Stale'],
  Neutral: ['○', 'Neutral'],
  Skipped: ['○', 'Skipped'],
}

it.each(Object.entries(EXPECTED))(
  'shows a symbol and tells screen readers the status for %s',
  (status, [symbol, label]) => {
    render(<StatusIcon value={status as StatusKey} />)
    expect(screen.getByText(symbol).getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByText(label).className).toContain('sr-only')
  },
)
