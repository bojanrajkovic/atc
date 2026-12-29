import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ConnectionManager } from '@/lib/connection'
import { connectionStore } from '@/lib/stores/connection'
import { resetStores } from '@/lib/test-utils/store'
import { useConnection } from './use-connection'

afterEach(() => {
  vi.restoreAllMocks()
  resetStores()
})

it('connects, reconnects once per request, and stops on unmount', () => {
  const connect = vi.spyOn(ConnectionManager.prototype, 'connect').mockResolvedValue()
  const reconnect = vi.spyOn(ConnectionManager.prototype, 'reconnect').mockReturnValue()
  const destroy = vi.spyOn(ConnectionManager.prototype, 'destroy')

  const { unmount } = renderHook(useConnection)
  expect(connect).toHaveBeenCalledOnce()

  // Other changes to the store don't reconnect.
  act(() => connectionStore.getState().recordEvent())
  expect(reconnect).not.toHaveBeenCalled()
  act(() => connectionStore.getState().requestReconnect())
  act(() => connectionStore.getState().requestReconnect())
  expect(reconnect).toHaveBeenCalledTimes(2)

  unmount()
  expect(destroy).toHaveBeenCalledOnce()
  connectionStore.getState().requestReconnect()
  expect(reconnect).toHaveBeenCalledTimes(2)
})
