/** React hook following the hash route. */
import { useCallback, useSyncExternalStore } from 'react'
import { parseRoute, routeToHash, type Route } from '../lib/router'

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

export function useRoute(): [Route, (route: Route) => void] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  const navigate = useCallback((route: Route) => {
    window.location.hash = routeToHash(route)
  }, [])
  return [parseRoute(hash), navigate]
}
