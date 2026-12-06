// Global test setup: DOM matchers and an in-memory IndexedDB for Dexie.
import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

afterEach(() => {
  cleanup()
  localStorage.clear()
  window.location.hash = ''
})
