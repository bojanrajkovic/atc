import type { StateSnapshot } from '../src/lib/types/generated/StateSnapshot'
import { expect, test } from './lib/fixtures'
import { bigintReplacer, makeRunEvent, sendWS, WS_MOCK_INIT_SCRIPT } from './lib/ws-mock'

/**
 * Tests the skeleton that shows before the first snapshot loads, and the caption that shows when the
 * app is connected with zero runs.
 */
test.describe('EmptyState', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(WS_MOCK_INIT_SCRIPT)
  })

  test('shows a skeleton until the first snapshot loads', async ({ page }) => {
    let stateRoute: Parameters<Parameters<typeof page.route>[1]>[0] | null = null

    // Delay /v1/state so we can observe the skeleton
    await page.route('**/v1/state', (route) => {
      stateRoute = route
    })

    await page.goto('/')

    const skeleton = page.getByTestId('dashboard-skeleton').getByText('In progress')
    await expect(skeleton).toBeVisible()
    await expect(page.getByText('Connecting…')).toBeAttached()
    await expect(page.getByText('No active runners')).not.toBeVisible()

    // EmptyState caption should NOT be visible yet
    await expect(page.getByText('Watching for runs.')).not.toBeVisible()

    // Fulfill with empty snapshot — connection is now established
    await stateRoute!.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(
        {
          lastSeq: 1n,
          runs: [],
          jobs: [],
          runnerPoolCapacities: [],
          displayTtlSeconds: 0,
        } satisfies StateSnapshot,
        bigintReplacer,
      ),
    })

    // EmptyState caption now shows
    await expect(page.getByText('Watching for runs.')).toBeVisible()
    await expect(skeleton).not.toBeVisible()
  })

  test('EmptyState shows "Watching for runs." when connected with 0 runs', async ({ page }) => {
    await page.route('**/v1/state', (route) => {
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify(
          {
            lastSeq: 1n,
            runs: [],
            jobs: [],
            runnerPoolCapacities: [],
            displayTtlSeconds: 0,
          } satisfies StateSnapshot,
          bigintReplacer,
        ),
      })
    })

    await page.goto('/')

    await expect(page.getByText('Watching for runs.')).toBeVisible()
  })

  /**
   * EmptyState disappears when a run arrives.
   */
  test('EmptyState disappears when first run arrives via WS event', async ({ page }) => {
    await page.route('**/v1/state', (route) => {
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify(
          {
            lastSeq: 1n,
            runs: [],
            jobs: [],
            runnerPoolCapacities: [],
            displayTtlSeconds: 0,
          } satisfies StateSnapshot,
          bigintReplacer,
        ),
      })
    })

    await page.goto('/')

    // Confirm EmptyState is visible initially
    await expect(page.getByText('Watching for runs.')).toBeVisible()

    // Send a run event
    await sendWS(
      page,
      makeRunEvent(2, {
        runId: 999,
        displayTitle: 'Deploy — main',
        createdAt: '2026-05-02T10:00:00Z',
        runStartedAt: null,
        updatedAt: '2026-05-02T10:00:00Z',
        action: { type: 'Requested' },
      }),
    )

    // EmptyState should be gone; card appears
    await expect(page.getByText('Watching for runs.')).not.toBeVisible()
    await expect(page.locator('article[data-run-id="999"]')).toBeVisible()
  })
})
