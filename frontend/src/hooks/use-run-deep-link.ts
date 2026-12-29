import { useEffect } from 'react'
import { connectionStore } from '@/lib/stores/connection'
import { runStore } from '@/lib/stores/runs'
import { uiStore } from '@/lib/stores/ui'
import { formatUrlForRunId, parseRunIdFromUrl } from '@/lib/url-state'

function removeRunFromUrl(): void {
  // Uses replaceState, because a history entry for a run that's gone would trap the back button.
  history.replaceState(null, '', formatUrlForRunId(null, window.location.href))
}

/**
 * Syncs `?run=` with the selected run. See "Deep links" in docs/architecture/frontend-app.md.
 */
export function useRunDeepLink(): void {
  useEffect(() => {
    // Opens the run in the URL only after the first snapshot loads. Until then, the store can't
    // tell whether the run exists, and writing the empty selection to the URL would erase the link.
    let linkApplied = false

    function applyLink() {
      if (linkApplied || connectionStore.getState().status !== 'connected') return
      const runId = parseRunIdFromUrl(window.location.href)
      if (runId !== null) {
        if (runStore.getState().runs.has(runId)) uiStore.getState().openRun(runId)
        else removeRunFromUrl()
      }
      linkApplied = true
    }

    function onPopState() {
      const runId = parseRunIdFromUrl(window.location.href)
      if (runId === uiStore.getState().selectedRunId) return
      if (runId !== null && runStore.getState().runs.has(runId)) {
        uiStore.getState().openRun(runId)
        return
      }
      if (connectionStore.getState().status !== 'connected') linkApplied = false
      else if (runId !== null) removeRunFromUrl()
      uiStore.setState({ selectedRunId: null })
    }

    applyLink()
    const unsubscribeConnection = connectionStore.subscribe(applyLink)
    const unsubscribeUi = uiStore.subscribe(({ selectedRunId }, previous) => {
      if (!linkApplied || selectedRunId === previous.selectedRunId) return
      if (parseRunIdFromUrl(window.location.href) === selectedRunId) return
      history.pushState(null, '', formatUrlForRunId(selectedRunId, window.location.href))
    })
    window.addEventListener('popstate', onPopState)

    return () => {
      unsubscribeConnection()
      unsubscribeUi()
      window.removeEventListener('popstate', onPopState)
    }
  }, [])
}
