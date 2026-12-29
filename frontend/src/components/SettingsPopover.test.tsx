import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { uiStore } from '@/lib/stores/ui'
import { resetStores } from '@/lib/test-utils/store'
import { SettingsPopover } from './SettingsPopover'

afterEach(resetStores)

function openSettings() {
  render(<SettingsPopover />)
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
}
const theme = (name: string) => screen.getByRole('button', { name })

it('shows its controls only when opened', () => {
  render(<SettingsPopover />)
  expect(screen.queryByRole('switch')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  expect(screen.getAllByRole('switch')).toHaveLength(2)
})

it('switches the theme, and keeps it when the active one is pressed again', () => {
  openSettings()
  expect(theme('radar').getAttribute('aria-pressed')).toBe('true')

  fireEvent.click(theme('warm'))
  expect(uiStore.getState().theme).toBe('warm')
  expect(theme('warm').getAttribute('aria-pressed')).toBe('true')
  expect(theme('radar').getAttribute('aria-pressed')).toBe('false')

  fireEvent.click(theme('warm'))
  expect(uiStore.getState().theme).toBe('warm')
})

it.each([
  ['Toggle light mode', 'mode', 'light', 'dark'],
  ['Toggle compact density', 'density', 'compact', 'comfortable'],
] as const)('%s switches both ways', (name, setting, on, off) => {
  openSettings()
  const toggle = screen.getByRole('switch', { name })
  expect(toggle.getAttribute('aria-checked')).toBe('false')

  fireEvent.click(toggle)
  expect(uiStore.getState()[setting]).toBe(on)
  expect(toggle.getAttribute('aria-checked')).toBe('true')

  fireEvent.click(toggle)
  expect(uiStore.getState()[setting]).toBe(off)
})
