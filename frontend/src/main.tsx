import './app.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/App'
import { eventDispatcher } from '@/lib/dispatcher'
import { poolKey } from '@/lib/filters/pool'
import { connectionStore } from '@/lib/stores/connection'
import { paletteStore } from '@/lib/stores/palette'
import { runStore } from '@/lib/stores/runs'
import { startClock, uiStore } from '@/lib/stores/ui'

// The e2e tests read and change state through these.
if (import.meta.env.DEV) {
  window.__stores = { runStore, connectionStore, uiStore, paletteStore, poolKey }
  window.eventDispatcher = eventDispatcher
}

const root = document.getElementById('app')
if (root === null) throw new Error('Could not find root element with id="app"')

startClock()
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
