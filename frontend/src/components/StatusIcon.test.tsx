import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { STATUS_KEYS } from '@/lib/format/status-key'
import { StatusIcon } from './StatusIcon'

it('uses a different icon for each status', () => {
  const icons = STATUS_KEYS.map(
    (status) => render(<StatusIcon value={status} />).container.querySelector('svg')?.innerHTML,
  )
  expect(new Set(icons).size).toBe(STATUS_KEYS.length)
})
