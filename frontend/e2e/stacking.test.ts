import { expect, test } from './lib/fixtures'
import { pressEscape, setupMockedPage } from './lib/page-setup'
import { makeRunEvent, sendWS } from './lib/ws-mock'

/**
 * Cross-platform Cmd/Ctrl+K chord. Uses Meta on macOS, Control elsewhere.
 * Applied to every chord press so CI (Linux) works alongside local macOS.
 */
const cmdOrCtrl = process.platform === 'darwin' ? 'Meta' : 'Control'

/**
 * Seed run id=1 via WS and open the run dialog by clicking the RunCard's
 * activate button.
 */
async function seedAndOpenDialogViaClick(page: import('@playwright/test').Page) {
  await sendWS(
    page,
    makeRunEvent(1, {
      runId: 1,
      displayTitle: 'CI — stacking-test',
      createdAt: new Date().toISOString(),
      runStartedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      action: { type: 'InProgress' },
    }),
  )
  // Wait for the card to render before clicking
  await page.waitForSelector('.run-card', { timeout: 5_000 })
  const card = page.locator('.run-card').first()
  await card.locator('.run-card-activate').click()
  await page.waitForSelector('[role="dialog"]', { timeout: 5_000 })
}

test.describe('Run dialog + command palette stacking', () => {
  test.beforeEach(async ({ page }) => {
    await setupMockedPage(page, { stubHover: true })
    await seedAndOpenDialogViaClick(page)
  })

  test('interactivity — Cmd+K opens palette on top of the run dialog; second Cmd+K closes it', async ({
    page,
  }) => {
    await page.keyboard.press(`${cmdOrCtrl}+k`)

    // Both stores reflect the open state
    expect(await page.evaluate(() => window.__stores!.paletteStore.getState().paletteOpen)).toBe(
      true,
    )
    expect(
      await page.evaluate(() => window.__stores!.uiStore.getState().selectedRunId),
    ).not.toBeNull()

    // Palette dialog is visible — assert on palette-specific element
    await expect(page.locator('[data-slot="command-input"]')).toBeVisible()

    // The run dialog and the palette are both open
    await expect(page.locator('[data-slot$="-content"][role="dialog"][data-open]')).toHaveCount(2)

    // Second Cmd+K closes the palette (toggle behavior)
    await page.keyboard.press(`${cmdOrCtrl}+k`)
    expect(await page.evaluate(() => window.__stores!.paletteStore.getState().paletteOpen)).toBe(
      false,
    )

    // The run dialog is still open
    expect(
      await page.evaluate(() => window.__stores!.uiStore.getState().selectedRunId),
    ).not.toBeNull()
  })

  test('interactivity — only one backdrop overlay is visible when both dialogs are open', async ({
    page,
  }) => {
    await page.keyboard.press(`${cmdOrCtrl}+k`)
    await expect(page.locator('[data-slot="command-input"]')).toBeVisible()

    const transparent = 'rgba(0, 0, 0, 0)'
    const portals = page.locator('[data-slot="dialog-portal"]')
    const overlay = page.locator('[data-slot="dialog-overlay"]')
    const runDialog = portals.filter({ has: page.locator('.run-dialog') })
    const palette = portals.filter({ has: page.locator('[data-slot="command-input"]') })
    await expect(runDialog.locator(overlay)).not.toHaveCSS('background-color', transparent)
    await expect(palette.locator(overlay)).toHaveCSS('background-color', transparent)
  })

  test('interactivity — Esc closes the palette first and then the run dialog, and focus returns to the previous element each time', async ({
    page,
  }) => {
    await page.keyboard.press(`${cmdOrCtrl}+k`)
    await expect(page.locator('[data-slot="command-input"]')).toBeVisible()

    // First Esc: closes palette only
    await pressEscape(page)

    expect(await page.evaluate(() => window.__stores!.paletteStore.getState().paletteOpen)).toBe(
      false,
    )
    expect(
      await page.evaluate(() => window.__stores!.uiStore.getState().selectedRunId),
    ).not.toBeNull()

    // Focus returns to where it was in the run dialog
    await expect(page.getByRole('button', { name: 'Close run details' })).toBeFocused()

    // Second Esc: closes the run dialog
    await pressEscape(page)

    expect(await page.evaluate(() => window.__stores!.uiStore.getState().selectedRunId)).toBeNull()

    // Focus returns to the run's card
    await expect(page.locator('.run-card-activate')).toBeFocused()
  })

  test('interactivity — click outside palette closes palette while the run dialog stays open', async ({
    page,
  }) => {
    await page.keyboard.press(`${cmdOrCtrl}+k`)
    await expect(page.locator('[data-slot="command-input"]')).toBeVisible()

    // Wait until the run dialog and the palette are both open.
    await expect(page.locator('[data-slot$="-content"][role="dialog"][data-open]')).toHaveCount(2)

    // Give the palette two frames to start listening for outside clicks. Don't retry the
    // click instead: once the palette closes, a second click would close the run dialog.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    )

    // This point is outside both dialogs.
    await page.mouse.click(5, 5)

    // Only the palette closes.
    await page.waitForFunction(
      () => window.__stores!.paletteStore.getState().paletteOpen === false,
      {
        timeout: 3_000,
      },
    )
    expect(
      await page.evaluate(() => window.__stores!.uiStore.getState().selectedRunId),
    ).not.toBeNull()
  })
})
