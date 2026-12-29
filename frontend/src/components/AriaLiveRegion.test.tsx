import { act, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { liveRegion } from '@/lib/aria/live-region'
import { AriaLiveRegion } from './AriaLiveRegion'

afterEach(() => liveRegion.store.setState(liveRegion.store.getInitialState(), true))

it('announces messages politely, and waits while a burst is being counted', () => {
  render(<AriaLiveRegion />)
  const region = screen.getByRole('status', { name: 'Workflow run updates' })
  expect(region.getAttribute('aria-live')).toBe('polite')
  expect(region.getAttribute('aria-atomic')).toBe('true')
  // A bare or missing attribute reads differently from "false" in some screen readers.
  expect(region.getAttribute('aria-busy')).toBe('false')
  expect(region.textContent).toBe('')

  act(() => liveRegion.store.setState({ busy: true }))
  expect(region.getAttribute('aria-busy')).toBe('true')

  act(() => liveRegion.store.setState({ message: '4 runs queued.', busy: false }))
  expect(region.getAttribute('aria-busy')).toBe('false')
  expect(region.textContent).toBe('4 runs queued.')
})
