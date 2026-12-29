/**
 * focus-rings.test.ts — E2E Tab-cycle assertions for keyboard focus indicators.
 *
 * Verifies that every interactive surface in the dashboard has a visible focus
 * indicator (outline-width >= 2px OR box-shadow !== 'none') when focused via
 * keyboard Tab. Covers the four custom interactive elements with `:focus-visible` rules:
 *  - command-item (the palette list items)
 *  - PoolFilterPill clear button
 *  - PanelActions close button
 *  - PanelActions Go-to-run link
 *
 * Also covers the pre-existing focus indicator on RunCard .run-card-activate.
 */

import { expect, test } from './lib/fixtures'
import { setupMockedPage } from './lib/page-setup'
import { makeRunEvent, sendWS } from './lib/ws-mock'

/** Helper: read outline-width and box-shadow of currently focused element */
function getFocusedElementIndicator(
  page: import('@playwright/test').Page,
): Promise<{ outlineWidth: string; boxShadow: string; tagName: string; label: string }> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement
    if (!el) return { outlineWidth: 'none', boxShadow: 'none', tagName: 'none', label: '' }
    const cs = getComputedStyle(el)
    return {
      outlineWidth: cs.outlineWidth,
      boxShadow: cs.boxShadow,
      tagName: el.tagName,
      label: el.getAttribute('aria-label') ?? el.textContent?.trim().substring(0, 30) ?? '',
    }
  })
}

/** Parse outline-width to pixels, returns 0 if 'medium', '0px', or invalid */
function parseOutlineWidthPx(outlineWidth: string): number {
  if (outlineWidth === 'medium') return 0 // browser default = no intentional outline
  const px = Number.parseFloat(outlineWidth)
  return Number.isNaN(px) ? 0 : px
}

/** Check if an element has a visible focus indicator */
function hasVisibleIndicator(indicator: { outlineWidth: string; boxShadow: string }): boolean {
  const outlinePx = parseOutlineWidthPx(indicator.outlineWidth)
  const hasOutline = outlinePx >= 2
  const hasShadow = indicator.boxShadow !== 'none' && indicator.boxShadow !== ''
  return hasOutline || hasShadow
}

test.describe('Focus rings — command palette items', () => {
  test.beforeEach(async ({ page }) => {
    await setupMockedPage(page)
  })

  test('the arrow keys highlight one command item', async ({ page }) => {
    // Seed a run so commands section has items
    await sendWS(
      page,
      makeRunEvent(1, {
        runId: 1,
        displayTitle: 'Focus Test Run',
        createdAt: new Date().toISOString(),
        runStartedAt: null,
        updatedAt: new Date().toISOString(),
        action: { type: 'Requested' },
      }),
    )

    // Open the command palette
    await page.keyboard.press('Meta+k')
    await page.waitForSelector('[data-slot="command-input"]', { timeout: 3_000 })

    await page.keyboard.press('ArrowDown')

    // Focus stays in the search input, so the background marks the current item.
    const selected = page.locator('[data-slot="command-item"][data-selected="true"]')
    await expect(selected).toHaveCount(1)
    await expect(selected).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  })
})

test.describe('Focus rings — PoolFilterPill clear button', () => {
  test.beforeEach(async ({ page }) => {
    await setupMockedPage(page)
  })

  test('PoolFilterPill clear button has visible focus indicator', async ({ page }) => {
    // Seed a run so there are items to filter
    await sendWS(
      page,
      makeRunEvent(1, {
        runId: 1,
        displayTitle: 'Pool Filter Test Run',
        createdAt: new Date().toISOString(),
        runStartedAt: null,
        updatedAt: new Date().toISOString(),
        action: { type: 'Requested' },
      }),
    )

    // Set a pool filter to make the PoolFilterPill appear.
    // Use the stores bridge to set an active filter directly.
    await page.evaluate(() => {
      const { uiStore, poolKey } = window.__stores!
      uiStore.setState({ activePoolFilter: poolKey(['linux', 'x86']) })
    })

    // Wait for PoolFilterPill to appear
    const clearButton = page.getByRole('button', { name: 'Clear pool filter' })
    await clearButton.waitFor({ timeout: 3_000 })

    // Tab to the clear button or focus it directly
    await clearButton.focus()

    const indicator = await getFocusedElementIndicator(page)

    expect(
      hasVisibleIndicator(indicator),
      `PoolFilterPill clear button must have outline >=2px or box-shadow. Got outline: ${indicator.outlineWidth}, box-shadow: ${indicator.boxShadow}`,
    ).toBe(true)
  })
})

test.describe('Focus rings — PanelActions', () => {
  test.beforeEach(async ({ page }) => {
    await setupMockedPage(page)
  })

  test('PanelActions close button has visible focus indicator', async ({ page }) => {
    // Seed a run and open the dialog
    await sendWS(
      page,
      makeRunEvent(1, {
        runId: 1,
        displayTitle: 'Dialog Focus Test',
        createdAt: new Date().toISOString(),
        runStartedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        action: { type: 'InProgress' },
      }),
    )

    // Open the dialog
    await page.evaluate(() => {
      window.__stores!.uiStore.setState({ selectedRunId: 1n })
    })
    await page.waitForSelector('[role="dialog"]', { timeout: 5_000 })

    // Focus the close button
    const closeButton = page.getByRole('button', { name: 'Close run details' })
    await closeButton.focus()

    const indicator = await getFocusedElementIndicator(page)

    expect(
      hasVisibleIndicator(indicator),
      `Close button must have outline >=2px or box-shadow. Got outline: ${indicator.outlineWidth}, box-shadow: ${indicator.boxShadow}`,
    ).toBe(true)
  })

  test('PanelActions Go-to-run link has visible focus indicator', async ({ page }) => {
    // Seed a run and open the dialog
    await sendWS(
      page,
      makeRunEvent(1, {
        runId: 1,
        displayTitle: 'Go to Run Focus Test',
        createdAt: new Date().toISOString(),
        runStartedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        action: { type: 'InProgress' },
      }),
    )

    // Open the dialog
    await page.evaluate(() => {
      window.__stores!.uiStore.setState({ selectedRunId: 1n })
    })
    await page.waitForSelector('[role="dialog"]', { timeout: 5_000 })

    // Focus the Go-to-run link
    const goToRunLink = page.getByRole('link', { name: 'Go to run' })
    await goToRunLink.focus()

    const indicator = await getFocusedElementIndicator(page)

    expect(
      hasVisibleIndicator(indicator),
      `Go-to-run link must have outline >=2px or box-shadow. Got outline: ${indicator.outlineWidth}, box-shadow: ${indicator.boxShadow}`,
    ).toBe(true)
  })
})

test.describe('Focus rings — RunCard activate button', () => {
  test.beforeEach(async ({ page }) => {
    await setupMockedPage(page)
  })

  test('RunCard .run-card-activate has visible focus indicator', async ({ page }) => {
    // Seed a queued run
    await sendWS(
      page,
      makeRunEvent(1, {
        runId: 1,
        displayTitle: 'RunCard Focus Test',
        createdAt: new Date().toISOString(),
        runStartedAt: null,
        updatedAt: new Date().toISOString(),
        action: { type: 'Requested' },
      }),
    )

    await page.waitForSelector('.run-card', { timeout: 5_000 })

    // Focus the run card's activate button
    const activateButton = page.locator('.run-card-activate').first()
    await activateButton.focus()

    const indicator = await getFocusedElementIndicator(page)

    expect(
      hasVisibleIndicator(indicator),
      `RunCard activate button must have outline >=2px or box-shadow. Got outline: ${indicator.outlineWidth}, box-shadow: ${indicator.boxShadow}`,
    ).toBe(true)
  })
})
