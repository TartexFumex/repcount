/**
 * Service worker registration state (offline readiness and updates).
 * Wraps vite-plugin-pwa's React hook; the virtual module is replaced by a
 * stub in unit tests (see vite.config.ts).
 */
import { useRegisterSW } from 'virtual:pwa-register/react'

export interface PwaState {
  /** True once the app and the AI model are cached for offline use. */
  offlineReady: boolean
  /** True right after the first successful caching (to show a one-time notice). */
  offlineJustReady: boolean
  /** True when a new version has been downloaded and waits for a reload. */
  needRefresh: boolean
  /** Activates the new version and reloads the page. */
  update: () => void
  /** Hides the update / offline-ready banner. */
  dismiss: () => void
}

export function usePwa(): PwaState {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()
  // A page already controlled by a service worker was served from the cache:
  // it is offline-ready even if the "offline ready" event fired long ago.
  const controlled = typeof navigator !== 'undefined' && !!navigator.serviceWorker?.controller
  return {
    offlineReady: offlineReady || controlled,
    offlineJustReady: offlineReady,
    needRefresh,
    update: () => void updateServiceWorker(true),
    dismiss: () => {
      setOfflineReady(false)
      setNeedRefresh(false)
    },
  }
}
