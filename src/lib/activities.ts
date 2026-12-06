/**
 * An "activity" is anything the user can start from the home screen: a
 * repetition exercise (counted) or a street workout hold (timed).
 */
import { EXERCISE_IDS, isExerciseId, type ExerciseId } from './exercises'
import { HOLD_IDS, isHoldId } from './holds/definitions'
import type { HoldId } from './holds/types'

export type ActivityId = ExerciseId | HoldId

export const ACTIVITY_IDS: readonly ActivityId[] = [...EXERCISE_IDS, ...HOLD_IDS]

export function isActivityId(value: unknown): value is ActivityId {
  return isExerciseId(value) || isHoldId(value)
}

/** True for timed holds, false for counted exercises. */
export function isHold(id: ActivityId): id is HoldId {
  return isHoldId(id)
}

/** A record with one zero per activity (totals, records…). */
export function zeroPerActivity(): Record<ActivityId, number> {
  return Object.fromEntries(ACTIVITY_IDS.map((id) => [id, 0])) as Record<ActivityId, number>
}

/** Formats a hold duration: "8 s", "45 s", "1:05". */
export function formatHold(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  if (seconds < 60) return `${seconds} s`
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, '0')}`
}

export { HOLD_IDS, isHoldId }
export type { HoldId }
