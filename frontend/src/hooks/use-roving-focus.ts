import { type FocusEvent, type KeyboardEvent, useLayoutEffect, useRef, useState } from 'react'
import { findCardButton } from '@/lib/roving/find-card'
import { type Columns, isArrowKey, locate, resolveTarget } from '@/lib/roving/geometry'

/**
 * Moves focus between cards with the arrow keys. Only one card, `tabStopRunId`, is in the tab order.
 * Spread `boardProps` on the element that contains the cards.
 */
export function useRovingFocus(columns: Columns) {
  const [focusedRunId, setFocusedRunId] = useState<bigint | null>(null)
  const boardHasFocus = useRef(false)

  const firstRunId = columns.find((runs) => runs.length > 0)?.[0]?.id ?? null
  const tabStopRunId = locate(focusedRunId, columns) === null ? firstRunId : focusedRunId

  // Removing a focused card moves focus to <body> without a blur event, so `boardHasFocus` is still
  // true. This focuses the run's new card if the run moved to another column, or the first card if
  // the run is gone.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a card can only disappear when columns change
  useLayoutEffect(() => {
    if (!boardHasFocus.current || document.activeElement !== document.body) return
    const card = findCardButton(tabStopRunId)
    if (card === null) boardHasFocus.current = false
    else card.focus()
  }, [columns, tabStopRunId])

  function onFocus(event: FocusEvent) {
    boardHasFocus.current = true
    const runId = event.target.closest<HTMLElement>('[data-run-id]')?.dataset.runId
    if (runId !== undefined) setFocusedRunId(BigInt(runId))
  }

  function onBlur(event: FocusEvent) {
    boardHasFocus.current = event.currentTarget.contains(event.relatedTarget)
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    if (!isArrowKey(event.key)) return
    event.preventDefault()
    const target = resolveTarget(tabStopRunId, event.key, columns)
    if (target !== null) findCardButton(target)?.focus()
  }

  return { tabStopRunId, boardProps: { onFocus, onBlur, onKeyDown } }
}
