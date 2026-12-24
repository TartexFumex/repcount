/**
 * Hash-based routing.
 *
 * GitHub Pages serves static files only and cannot rewrite /repcount/history
 * to index.html, so routes live in the URL hash (#/history) instead.
 */
import { isActivityId, type ActivityId } from './activities'
import { isLibraryId, type LibraryId } from './library'

/** Id used in the address of the editor to create a workout. */
export const NEW_WORKOUT = 'new'

export type Route =
  | { name: 'home' }
  | { name: 'history' }
  | { name: 'settings' }
  | { name: 'guide' }
  | { name: 'session'; exercise: ActivityId }
  | { name: 'workouts' }
  | { name: 'workout'; id: string }
  /** `adding`: the exercise picker is open. It has its own address so that "back" closes it. */
  | { name: 'workout-edit'; id: string; adding?: true }
  | { name: 'workout-run'; id: string }
  | { name: 'library'; exercise?: LibraryId }

function parseWorkoutRoute(id: string | undefined, action?: string, sub?: string): Route {
  if (!id) return { name: 'workouts' }
  if (action === 'edit') return sub === 'add' ? { name: 'workout-edit', id, adding: true } : { name: 'workout-edit', id }
  if (action === 'run') return { name: 'workout-run', id }
  return { name: 'workout', id }
}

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
    case 'workouts':
      return parseWorkoutRoute(parts[1], parts[2], parts[3])
    case 'library':
      return isLibraryId(parts[1]) ? { name: 'library', exercise: parts[1] } : { name: 'library' }
    default:
      return { name: 'home' }
  }
}

/** Builds the hash of a Route. */
export function routeToHash(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/'
    case 'session':
      return `#/session/${route.exercise}`
    case 'workout':
      return `#/workouts/${route.id}`
    case 'workout-edit':
      return `#/workouts/${route.id}/edit${route.adding ? '/add' : ''}`
    case 'workout-run':
      return `#/workouts/${route.id}/run`
    case 'library':
      return route.exercise ? `#/library/${route.exercise}` : '#/library'
    default:
      return `#/${route.name}`
  }
}
