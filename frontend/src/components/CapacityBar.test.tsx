import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CapacityBar, capacityColor } from './CapacityBar'

describe('capacityColor', () => {
  it.each([
    [0, 'bg-success'],
    [0.69, 'bg-success'],
    [0.7, 'bg-running'],
    [0.99, 'bg-running'],
    [1, 'bg-failed'],
    [1.5, 'bg-failed'],
  ])('at %d is %s', (ratio, color) => {
    expect(capacityColor(ratio)).toBe(color)
  })
})

describe('CapacityBar', () => {
  it('tells screen readers how full the pool is', () => {
    render(<CapacityBar used={3} total={4} />)
    const meter = screen.getByRole('meter', { name: 'Pool capacity' })
    expect(meter.getAttribute('aria-valuenow')).toBe('3')
    expect(meter.getAttribute('aria-valuemax')).toBe('4')
    expect(meter.getAttribute('aria-valuetext')).toBe('3 of 4')
  })

  it('caps the bar at full, but reports the real count to screen readers', () => {
    render(<CapacityBar used={6} total={4} />)
    const meter = screen.getByRole('meter')
    expect(meter.getAttribute('aria-valuenow')).toBe('4')
    expect(meter.getAttribute('aria-valuetext')).toBe('6 of 4')
  })

  it('is empty for a pool with a declared capacity of 0', () => {
    render(<CapacityBar used={0} total={0} />)
    expect(screen.getByRole('meter').getAttribute('aria-valuenow')).toBe('0')
  })
})
