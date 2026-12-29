/**
 * Returns the button on a run's card. When the run has no card, returns the button that's in the
 * tab order.
 *
 * React recreates a card when its run changes column, so a saved element would go stale.
 */
export function findCardButton(runId: bigint | null): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>(`.run-card[data-run-id="${runId}"] .run-card-activate`) ??
    document.querySelector<HTMLElement>('.run-card-activate[tabindex="0"]')
  )
}
