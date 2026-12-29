import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { connectionStore } from '@/lib/stores/connection'
import { resetStores } from '@/lib/test-utils/store'
import { ConfigReloadErrorBanner } from './ConfigReloadErrorBanner'

afterEach(() => {
  connectionStore.getState().dismissConfigReloadError()
  resetStores()
})

it('shows the reason until it is dismissed', () => {
  render(<ConfigReloadErrorBanner />)
  expect(screen.queryByRole('status')).toBeNull()

  act(() => connectionStore.getState().markConfigReloadError('capacity must be >= 1'))
  expect(screen.getByRole('status').textContent).toContain('capacity must be >= 1')

  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
  expect(screen.queryByRole('status')).toBeNull()
  expect(connectionStore.getState().configReloadError).toBeNull()
})
