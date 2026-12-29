import { render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { runStore } from '@/lib/stores/runs'
import {
  createMockJob,
  createMockRun,
  createMockRunner,
  createMockStep,
} from '@/lib/test-utils/factories'
import { resetStores } from '@/lib/test-utils/store'
import { RunPeek } from './RunPeek'

afterEach(resetStores)

function rows(container: HTMLElement) {
  return Object.fromEntries(
    [...container.querySelectorAll('dl > div')].map((row) => [
      row.querySelector('dt')?.textContent,
      row.querySelector('dd')?.textContent,
    ]),
  )
}

it('summarizes the run and the steps of all its jobs', () => {
  const run = createMockRun({
    id: 7n,
    displayTitle: 'Fix login',
    status: 'Completed',
    conclusion: 'Success',
    runStartedAt: '2026-04-17T10:00:00Z',
    updatedAt: '2026-04-17T10:02:14Z',
  })
  const done = createMockStep({ status: 'Completed' })
  const jobs = [
    createMockJob({ id: 1n, runId: 7n, runner: createMockRunner({ name: 'a' }), steps: [done] }),
    createMockJob({ id: 2n, runId: 7n, steps: [done, createMockStep({ number: 2n })] }),
  ]
  runStore.getState().loadSnapshot([run], jobs)

  const { container } = render(<RunPeek run={run} />)

  expect(screen.getByText('Fix login')).toBeTruthy()
  expect(rows(container)).toEqual({
    Status: 'Success',
    Jobs: '2',
    'Steps complete': '2/3',
    Duration: '2:14',
    Runner: 'a',
  })
})

it('leaves out the runner until there is one', () => {
  const { container } = render(<RunPeek run={createMockRun()} />)
  expect(rows(container)).not.toHaveProperty('Runner')
})
