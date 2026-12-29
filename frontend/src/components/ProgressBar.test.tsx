import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { ProgressBar } from './ProgressBar'

it('shows and announces how many jobs finished', () => {
  render(<ProgressBar completed={3} total={5} />)
  const bar = screen.getByRole('progressbar', { name: 'Jobs' })
  expect(bar.getAttribute('aria-valuenow')).toBe('3')
  expect(bar.getAttribute('aria-valuemax')).toBe('5')
  expect(bar.getAttribute('aria-valuetext')).toBe('3 of 5')
  expect(screen.getByText('Jobs 3 of 5')).toBeTruthy()
})

it('is empty before any job arrives', () => {
  render(<ProgressBar completed={0} total={0} />)
  const bar = screen.getByRole('progressbar')
  expect(bar.getAttribute('aria-valuenow')).toBe('0')
  expect(bar.getAttribute('aria-valuetext')).toBe('No jobs')
})
