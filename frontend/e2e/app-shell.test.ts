import { expect, test } from './lib/fixtures'

test.describe('App shell', () => {
  test('renders TopBar with logo and settings', async ({ page }) => {
    await page.goto('/')

    // Logo visible
    await expect(page.getByText('ATC', { exact: true })).toBeVisible()

    // Settings button visible
    await expect(page.getByRole('button', { name: /settings/i })).toBeVisible()

    // Connection indicator visible
    await expect(page.getByRole('status', { name: /connecting/i })).toBeVisible()
  })

  test('the empty board replaces the skeleton when the first attempt fails', async ({ page }) => {
    await page.routeWebSocket('**/v1/ws', () => {})
    await page.route('**/v1/state', (route) => route.fulfill({ status: 503 }))
    await page.goto('/')

    await expect(page.getByText('No active runners')).toBeVisible()
    await expect(page.getByText('Connecting…')).toBeVisible()
    await expect(page.getByTestId('dashboard-skeleton')).toHaveCount(0)
  })

  test('runner bar renders pool indicators with mock data', async ({ page }) => {
    // Mock WebSocket so ConnectionManager's connect() succeeds,
    // which triggers the /v1/state fetch
    await page.routeWebSocket('**/v1/ws', (ws) => {
      // Keep the WebSocket open — ConnectionManager proceeds to fetch state
      ws.onMessage(() => {
        // No-op: we don't need to respond to messages
      })
    })

    // Intercept /v1/state fetch — seed jobs so computePoolStats derives the pools
    await page.route('**/v1/state', (route) => {
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          lastSeq: 1,
          runs: [],
          jobs: [
            // InProgress job on the linux/x86_64 pool → derives 'Default' pool label
            {
              id: 1,
              name: 'build',
              runId: 1,
              status: 'InProgress',
              conclusion: null,
              runner: { id: 1, name: 'runner-1', groupName: 'Default' },
              labels: ['linux', 'x86_64'],
              steps: [],
              createdAt: '2026-01-01T00:00:00Z',
              startedAt: '2026-01-01T00:00:01Z',
              completedAt: null,
            },
            // InProgress job on the macos pool → derives 'macOS' pool label
            {
              id: 2,
              name: 'test-macos',
              runId: 2,
              status: 'InProgress',
              conclusion: null,
              runner: { id: 2, name: 'runner-2', groupName: 'macOS' },
              labels: ['macos'],
              steps: [],
              createdAt: '2026-01-01T00:00:00Z',
              startedAt: '2026-01-01T00:00:01Z',
              completedAt: null,
            },
          ],
        }),
      })
    })
    await page.goto('/')
    // Wait for state fetch to resolve and stores to populate.
    //
    // The first pool's runner reports groupName "Default", which is GitHub's
    // placeholder for "no custom runner group". Per issue #143, that placeholder
    // is treated as if no group were set, so the chip falls back to the joined
    // label list. The second pool's "macOS" is a real group name and renders as-is.
    await expect(page.getByText('linux, x86_64')).toBeVisible()
    await expect(page.getByText('macOS')).toBeVisible()
  })

  test('connection indicator shows connecting without backend', async ({ page }) => {
    await page.goto('/')

    const indicator = page.getByRole('status', { name: /connecting|reconnecting/i })
    await expect(indicator).toBeVisible()

    // Without a backend, ConnectionManager cycles connecting/reconnecting — never disconnected
    await expect(indicator).toHaveAttribute('aria-label', /connecting|reconnecting/i)
  })

  test('app shell fills full viewport height', async ({ page }) => {
    await page.goto('/')

    const viewportHeight = await page.evaluate(() => window.innerHeight)
    const shellHeight = await page.evaluate(() => {
      const shell = document.querySelector('[class*="h-dvh"]')
      return shell?.getBoundingClientRect().height ?? 0
    })

    expect(shellHeight).toBeCloseTo(viewportHeight, 0)
  })

  test('theme switching via popover updates document theme', async ({ page }) => {
    await page.goto('/')

    // Open settings popover
    await page.getByRole('button', { name: /settings/i }).click()
    await page.waitForTimeout(100)

    // Click warm theme
    await page.locator('button[aria-label="warm"]').click()
    await page.waitForTimeout(100)

    // Verify data-theme updated
    const dataTheme = await page.locator('html').getAttribute('data-theme')
    expect(dataTheme).toBe('warm')
  })
})
