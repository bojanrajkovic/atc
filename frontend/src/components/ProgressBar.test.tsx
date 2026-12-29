import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { createMockJob } from '@/lib/test-utils/factories'
import { ProgressBar } from './ProgressBar'

const jobs = (count: number) =>
  Array.from({ length: count }, (_, i) => createMockJob({ id: BigInt(i), status: 'Queued' }))

const segmentColors = () =>
  [
    ...screen.getByRole('progressbar').querySelectorAll<HTMLElement>('[style*="--status-color"]'),
  ].map((segment) => segment.style.getPropertyValue('--status-color'))

it('shows each job in its status color, and counts the finished and failed ones', () => {
  render(
    <ProgressBar
      jobs={[
        createMockJob({ id: 1n, status: 'Completed', conclusion: 'Success' }),
        createMockJob({ id: 2n, status: 'Completed', conclusion: 'Failure' }),
        createMockJob({ id: 3n, status: 'Completed', conclusion: 'TimedOut' }),
        createMockJob({ id: 4n, status: 'InProgress' }),
        createMockJob({ id: 5n, status: 'Queued' }),
      ]}
    />,
  )
  const bar = screen.getByRole('progressbar', { name: 'Jobs' })
  expect(bar.getAttribute('aria-valuenow')).toBe('3')
  expect(bar.getAttribute('aria-valuemax')).toBe('5')
  expect(bar.getAttribute('aria-valuetext')).toBe('3 of 5, 2 failed')
  expect(segmentColors()).toEqual([
    'var(--success)',
    'var(--failed)',
    'var(--timed-out)',
    'var(--running)',
    'var(--queued)',
  ])
  expect(screen.getByText('Jobs 3 of 5')).toBeTruthy()
  expect(screen.getByText('2 failed')).toBeTruthy()
})

it.each([
  [20, 20],
  [21, 0],
])('gives %i jobs %i segments', (count, segments) => {
  render(<ProgressBar jobs={jobs(count)} />)
  expect(segmentColors()).toHaveLength(segments)
})

it('is empty before any job arrives', () => {
  render(<ProgressBar jobs={[]} />)
  const bar = screen.getByRole('progressbar')
  expect(bar.getAttribute('aria-valuenow')).toBe('0')
  expect(bar.getAttribute('aria-valuetext')).toBe('No jobs')
})
