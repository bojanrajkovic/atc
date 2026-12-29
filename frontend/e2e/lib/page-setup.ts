import type { Page } from '@playwright/test'
import { WS_MOCK_INIT_SCRIPT } from './ws-mock'

/** Options for {@link setupMockedPage}. All optional; the defaults reproduce the
 *  bare "empty snapshot, no hover, default viewport" setup most specs use. */
export interface SetupMockedPageOptions {
  /**
   * Stub `matchMedia` so the app detects a device that can't hover. That keeps the hover card
   * closed while a test moves focus with the keyboard.
   */
  stubHover?: boolean
  /** Explicit viewport applied before navigation. */
  viewport?: { width: number; height: number }
}

/**
 * Standard E2E page setup: install the JS-level WebSocket mock, stub
 * `GET /v1/state` with an empty snapshot, navigate to `/`, and wait for the
 * store bridge to be live and the connection to report `connected`.
 *
 * Specs seed runs/jobs after this resolves (via `sendWS` / `makeRunEvent`), so
 * the stubbed snapshot is intentionally empty.
 */
export async function setupMockedPage(
  page: Page,
  opts: SetupMockedPageOptions = {},
): Promise<void> {
  await page.addInitScript(WS_MOCK_INIT_SCRIPT)

  if (opts.stubHover) {
    await page.addInitScript(() => {
      const original = window.matchMedia
      window.matchMedia = (query: string): MediaQueryList => {
        if (query === '(hover: hover) and (pointer: fine)') {
          return {
            matches: false,
            media: query,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false,
            onchange: null,
          } as unknown as MediaQueryList
        }
        return original.call(window, query)
      }
    })
  }

  await page.route('**/v1/state', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ lastSeq: 1, runs: [], jobs: [] }),
    }),
  )

  if (opts.viewport) await page.setViewportSize(opts.viewport)

  await page.goto('/')

  await page.waitForFunction(
    () => window.__stores?.connectionStore.getState().status === 'connected',
    undefined,
    { timeout: 15_000 },
  )
}

/**
 * Waits until the top dialog has focus, then presses Esc. A dialog ignores Esc for its first two
 * frames, so pressing Esc too early closes the dialog behind it. Once the dialog has focus, it also
 * handles Esc.
 */
export async function pressEscape(page: Page) {
  await page.waitForFunction(() =>
    [...document.querySelectorAll('[role="dialog"]')].at(-1)?.contains(document.activeElement),
  )
  await page.keyboard.press('Escape')
}
