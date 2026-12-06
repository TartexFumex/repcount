/**
 * Hash-based routing.
 *
 * GitHub Pages serves static files only and cannot rewrite /repcount/history
 * to index.html, so routes live in the URL hash (#/history) instead.
 */
import { isActivityId, type ActivityId } from './activities'

export type Route =
  | { name: 'home' }
  | { name: 'history' }
  | { name: 'settings' }
  | { name: 'guide' }
  | { name: 'session'; exercise: ActivityId }

/** Parses a location hash ("#/session/pushup") into a Route. Unknown -> home. */
export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  switch (parts[0]) {
    case 'history':
    case 'settings':
    case 'guide':
      return { name: parts[0] as 'history' | 'settings' | 'guide' }
    case 'session':
      return isActivityId(parts[1]) ? { name: 'session', exercise: parts[1] } : { name: 'home' }
    default:
      return { name: 'home' }
  }
}

/** Builds the hash of a Route. */
export function routeToHash(route: Route): string {
  return route.name === 'session' ? `#/session/${route.exercise}` : route.name === 'home' ? '#/' : `#/${route.name}`
}
