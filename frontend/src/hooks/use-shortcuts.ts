import { useEffect } from 'react'
import { paletteStore } from '@/lib/stores/palette'
import { uiStore } from '@/lib/stores/ui'

/** Handles the global shortcuts: Cmd/Ctrl with K, D, or backslash. */
export function useShortcuts(): void {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!event.metaKey && !event.ctrlKey) return

      const target = event.target instanceof Element ? event.target : null
      const inPalette = target?.closest('[data-slot="command-input"]') != null
      if (!inPalette && target?.matches('input, textarea, [contenteditable="true"]')) return

      // Each of these overrides a browser shortcut, such as Cmd+D for bookmarks.
      switch (event.key) {
        case 'k':
          event.preventDefault()
          paletteStore.getState().toggle()
          break
        case 'd':
          event.preventDefault()
          uiStore.getState().toggleMode()
          paletteStore.getState().close()
          break
        case '\\':
          event.preventDefault()
          uiStore.getState().toggleDensity()
          paletteStore.getState().close()
          break
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
