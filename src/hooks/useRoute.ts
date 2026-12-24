/** React hook following the hash route. */
import { useMemo, useSyncExternalStore } from 'react'
import { parseRoute, routeToHash, type Route } from '../lib/router'

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

export interface Navigation {
  /** Opens a route, as a new entry of the browser history. */
  navigate: (route: Route) => void
  /** Opens a route in place of the current one, which "back" will skip. */
  replace: (route: Route) => void
  /** Same as the phone's back button, or `fallback` when the app was opened on this route. */
  back: (fallback: Route) => void
}

function navigate(route: Route) {
  const hash = routeToHash(route)
  if (hash === window.location.hash) return
  window.location.hash = hash
  // Marks the entries that have another screen of the app before them.
  window.history.replaceState({ inApp: true }, '')
}

function replace(route: Route) {
  window.history.replaceState(window.history.state, '', routeToHash(route))
  // The browser stays silent when an entry is replaced.
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

function back(fallback: Route) {
  const state = window.history.state as { inApp?: boolean } | null
  if (state?.inApp) window.history.back()
  else replace(fallback)
}

const NAVIGATION: Navigation = { navigate, replace, back }

export function useRoute(): [Route, Navigation] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  const route = useMemo(() => parseRoute(hash), [hash])
  return [route, NAVIGATION]
}
