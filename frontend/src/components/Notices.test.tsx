import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { connectionStore } from '@/lib/stores/connection'
import { resetStores } from '@/lib/test-utils/store'
import { Notices } from './Notices'

const refreshNow = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  refreshNow.mockClear()
  connectionStore.setState({ refreshNow })
})
afterEach(() => {
  connectionStore.getState().dismissConfigReloadError()
  resetStores()
  vi.useRealTimers()
})

function observe(...versions: string[]) {
  for (const version of versions) connectionStore.getState().observeServerVersion(version)
}
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const list = () => screen.queryByRole('dialog', { name: 'Notices' })
const announcement = () => screen.getByRole('status', { name: 'Notices' }).textContent

it('hides the button when there are no notices', () => {
  observe('v1', 'v1')
  render(<Notices />)
  expect(screen.queryByRole('button')).toBeNull()
  expect(announcement()).toBe('')
})

it('announces a config error, and lists it until the user dismisses it', () => {
  render(<Notices />)
  act(() => connectionStore.getState().markConfigReloadError('capacity must be >= 1'))
  expect(announcement()).toContain('capacity must be >= 1')
  expect(list()).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: '1 notice' }))
  expect(list()?.textContent).toContain('capacity must be >= 1')

  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
  expect(connectionStore.getState().configReloadError).toBeNull()
  expect(screen.queryByRole('button', { name: '1 notice' })).toBeNull()

  act(() => connectionStore.getState().markConfigReloadError('another error'))
  expect(list()).toBeNull()
})

it('opens by itself for a new version and counts down once a second', () => {
  render(<Notices />)
  act(() => observe('v1', 'v2'))
  expect(list()?.textContent).toContain('Refreshing in 30s')
  wait(1_000)
  expect(list()?.textContent).toContain('Refreshing in 29s')
  // The announcement leaves out the countdown, because screen readers would read out every second.
  expect(announcement()).toBe('A new build is available. The page will refresh shortly.')
})

it('reloads the page once, even when the list is closed', () => {
  observe('v1', 'v2')
  render(<Notices />)
  fireEvent.click(screen.getByRole('button', { name: '1 notice' }))
  wait(29_000)
  expect(list()).toBeNull()
  expect(refreshNow).not.toHaveBeenCalled()
  wait(5_000)
  expect(refreshNow).toHaveBeenCalledOnce()
})

it('restarts the countdown and reopens the list when a third version arrives', () => {
  observe('v1', 'v2')
  render(<Notices />)
  fireEvent.click(screen.getByRole('button', { name: '1 notice' }))
  wait(10_000)
  act(() => observe('v3'))
  expect(list()?.textContent).toContain('Refreshing in 30s')
  wait(25_000)
  expect(refreshNow).not.toHaveBeenCalled()
})

it('reloads the page when the user clicks Refresh now', () => {
  observe('v1', 'v2')
  render(<Notices />)
  fireEvent.click(screen.getByRole('button', { name: 'Refresh now' }))
  expect(refreshNow).toHaveBeenCalledOnce()
})
