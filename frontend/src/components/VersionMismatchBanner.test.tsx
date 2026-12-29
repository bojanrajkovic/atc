import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { connectionStore } from '@/lib/stores/connection'
import { resetStores } from '@/lib/test-utils/store'
import { VersionMismatchBanner } from './VersionMismatchBanner'

const refreshNow = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  refreshNow.mockClear()
  connectionStore.setState({ refreshNow })
})
afterEach(() => {
  resetStores()
  vi.useRealTimers()
})

function observe(...versions: string[]) {
  for (const version of versions) connectionStore.getState().observeServerVersion(version)
}
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const banner = () => screen.getByRole('status')

it('is hidden while the server version stays the same', () => {
  observe('v1', 'v1')
  render(<VersionMismatchBanner />)
  expect(screen.queryByRole('status')).toBeNull()
})

it('counts down once a second, then reloads the page once', () => {
  observe('v1', 'v2')
  render(<VersionMismatchBanner />)
  expect(banner().textContent).toContain('Refreshing in 30s')

  wait(1_000)
  expect(banner().textContent).toContain('Refreshing in 29s')

  wait(28_000)
  expect(refreshNow).not.toHaveBeenCalled()
  wait(5_000)
  expect(refreshNow).toHaveBeenCalledOnce()
})

it('starts over when a third version arrives', () => {
  observe('v1', 'v2')
  render(<VersionMismatchBanner />)
  wait(10_000)
  act(() => observe('v3'))
  expect(banner().textContent).toContain('Refreshing in 30s')
})

it('reloads right away on request', () => {
  observe('v1', 'v2')
  render(<VersionMismatchBanner />)
  fireEvent.click(screen.getByRole('button', { name: 'Refresh now' }))
  expect(refreshNow).toHaveBeenCalledOnce()
})

it('hides the countdown from screen readers, because they would announce every second', () => {
  observe('v1', 'v2')
  render(<VersionMismatchBanner />)
  expect(screen.getByText(/Refreshing in/).closest('[aria-hidden="true"]')).not.toBeNull()
  expect(screen.getByText('The page will refresh shortly.')).toBeDefined()
})
