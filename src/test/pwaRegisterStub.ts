// Test stand-in for vite-plugin-pwa's virtual module `virtual:pwa-register/react`.
import { useState } from 'react'

export function useRegisterSW() {
  return {
    offlineReady: useState(false),
    needRefresh: useState(false),
    updateServiceWorker: async () => {},
  }
}
