import type { Page } from '@playwright/test'
import { createMockJob, createMockRun } from '../src/lib/test-utils/factories'
import type { StateSnapshot } from '../src/lib/types/generated/StateSnapshot'
import type { WorkflowRun } from '../src/lib/types/generated/WorkflowRun'
import { expect, test } from './lib/fixtures'
import { bigintReplacer, WS_MOCK_INIT_SCRIPT } from './lib/ws-mock'

/**
 * Tests the responsive layout:
 * - how many columns fit at each width
 * - swiping between columns
 * - how the runner cards wrap or scroll
 * - that the page never scrolls sideways
 * - that each column scrolls on its own
 */

/** Build a minimal WorkflowRun fixture for snapshot injection */
function makeRun(id: number, status: WorkflowRun['status']): WorkflowRun {
  return createMockRun({
    id: BigInt(id),
    status,
    displayTitle: `Run ${id}`,
    htmlUrl: `https://github.com/test-org/test-repo/actions/runs/${id}`,
    createdAt: '2026-05-02T10:00:00Z',
    runStartedAt: status === 'Queued' ? null : '2026-05-02T10:00:10Z',
    updatedAt: '2026-05-02T10:00:00Z',
  })
}

/** Fulfill /v1/state with runs in all three columns and jobs in `poolCount` runner pools */
async function setupWithRuns(page: Page, poolCount = 0) {
  await page.route('**/v1/state', (route) => {
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(
        {
          lastSeq: 1n,
          runs: [makeRun(1, 'Queued'), makeRun(2, 'InProgress'), makeRun(3, 'Completed')],
          jobs: Array.from({ length: poolCount }, (_, i) =>
            createMockJob({
              id: BigInt(i),
              runId: 2n,
              status: 'InProgress',
              labels: [`pool-${i}`],
            }),
          ),
          runnerPoolCapacities: [],
          displayTtlSeconds: 0,
        } satisfies StateSnapshot,
        bigintReplacer,
      ),
    })
  })

  await page.goto('/')
  // Wait until kanban is populated
  await expect(page.getByRole('heading', { name: 'Queued' })).toBeVisible()
}

test.describe('Responsive layout', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(WS_MOCK_INIT_SCRIPT)
  })

  test('at 1024px, all three columns fit side by side', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 })
    await setupWithRuns(page)
    const columns = page.locator('[data-kanban-grid] > section')
    const boxes = await columns.evaluateAll((els) =>
      els.map((el) => {
        const { top, right } = el.getBoundingClientRect()
        return { top, right }
      }),
    )
    expect(boxes).toHaveLength(3)
    expect(new Set(boxes.map((box) => box.top)).size).toBe(1)
    expect(boxes[2]?.right).toBeLessThanOrEqual(1024)
  })

  for (const width of [640, 900, 1023]) {
    test(`at ${width}px, two columns and the edge of the third show in one row`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 700 })
      await setupWithRuns(page)
      const columns = page.locator('[data-kanban-grid] > section')
      const tops = await columns.evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().top),
      )
      expect(new Set(tops).size).toBe(1)

      const second = await columns.nth(1).boundingBox()
      const third = await columns.nth(2).boundingBox()
      expect((second?.x ?? 0) + (second?.width ?? 0)).toBeLessThan(width)
      expect(third?.x).toBeLessThan(width)

      await columns.nth(2).scrollIntoViewIfNeeded()
      await expect(columns.nth(2)).toBeInViewport({ ratio: 0.99 })
    })
  }

  test('a phone shows one column and the edge of the next, and swiping snaps to a column', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await setupWithRuns(page)
    const left = async (name: string) =>
      (await page.getByRole('region', { name }).boundingBox())?.x ?? Number.NaN

    expect(await left('Queued')).toBe(16)
    expect(await left('In progress')).toBeGreaterThan(300)
    expect(await left('In progress')).toBeLessThan(390)

    // This swipe is too short to reach the next column unless the board snaps to it.
    await page.locator('[data-kanban-grid]').evaluate((grid) => grid.scrollBy(250, 0))
    await expect.poll(() => left('In progress')).toBeCloseTo(16, 0)
  })

  test('at 390px, the runner cards scroll sideways in one row', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await setupWithRuns(page, 4)
    const cards = page.locator('[data-runner-bar] > li')
    await expect(cards).toHaveCount(5)
    const tops = await cards.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top))
    expect(new Set(tops).size).toBe(1)
    await cards.last().scrollIntoViewIfNeeded()
    await expect(cards.last()).toBeInViewport()
  })

  test('at 640px, the runner cards wrap instead of scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 800 })
    await setupWithRuns(page, 4)
    const hidden = await page
      .locator('[data-runner-bar]')
      .evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(hidden).toBe(0)
  })

  test('the board keeps most of a short window when there are many pools', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 500 })
    await setupWithRuns(page, 30)
    const board = await page.locator('[data-kanban-grid]').boundingBox()
    expect(board?.height).toBeGreaterThan(250)
    const lastCard = page.locator('[data-runner-bar] > li').last()
    await lastCard.scrollIntoViewIfNeeded()
    await expect(lastCard).toBeInViewport()
  })

  for (const width of [320, 480, 640, 900, 1280]) {
    test(`no horizontal scroll at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await setupWithRuns(page)

      const hasHScroll = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth
      })

      expect(hasHScroll).toBe(false)
    })
  }

  for (const width of [480, 1280])
    test(`${width}px width: column bodies scroll independently`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await setupWithRuns(page)

      const queuedList = page.locator('[data-kanban-grid] ul').first()
      const overflowY = await queuedList.evaluate((el) => getComputedStyle(el).overflowY)
      expect(overflowY).toBe('auto')
    })
})
