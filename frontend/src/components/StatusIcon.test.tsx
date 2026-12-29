import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { STATUS_KEYS } from '@/lib/format/status-key'
import { StatusIcon } from './StatusIcon'

it('gives every status a different icon', () => {
  const icons = STATUS_KEYS.map(
    (status) => render(<StatusIcon value={status} />).container.querySelector('svg')?.innerHTML,
  )
  expect(new Set(icons).size).toBe(STATUS_KEYS.length)
})
