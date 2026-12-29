import { vi } from 'vitest'

// jsdom's localStorage is unreliable, so this replaces it with a stub. uiStore reads localStorage
// when its module loads, so the stub must be in place before any test module loads.
const _mockLocalStorage = (() => {
  let store: Record<string, string> = {}
  return {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => {
      store[k] = v
    },
    removeItem: (k: string) => {
      delete store[k]
    },
    clear: () => {
      store = {}
    },
  }
})()
vi.stubGlobal('localStorage', _mockLocalStorage)

// RunCard calls matchMedia, which jsdom doesn't implement.
vi.stubGlobal(
  'matchMedia',
  vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
)
