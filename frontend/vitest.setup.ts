import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Testing Library registers its own cleanup only when Vitest's globals are on.
afterEach(cleanup)
