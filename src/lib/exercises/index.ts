/** Registry of the supported exercises. */
import { jumpingjack } from './jumpingjack'
import { pullup } from './pullup'
import { pushup } from './pushup'
import { situp } from './situp'
import type { Exercise, ExerciseId } from './types'

export const EXERCISES: Record<ExerciseId, Exercise> = { pushup, situp, pullup, jumpingjack }

/** Display order on the home screen. */
export const EXERCISE_IDS: readonly ExerciseId[] = ['pushup', 'situp', 'pullup', 'jumpingjack']

/** Type guard for values coming from the URL or storage. */
export function isExerciseId(value: unknown): value is ExerciseId {
  return typeof value === 'string' && Object.hasOwn(EXERCISES, value)
}

/** Angle shown to the user for a signal value of an exercise. */
export function displayAngle(id: ExerciseId, value: number): number {
  const toDisplay = EXERCISES[id].toDisplay
  return toDisplay ? toDisplay(value) : value
}

/** A record with one zero per exercise (totals, records…). */
export function zeroPerExercise(): Record<ExerciseId, number> {
  return Object.fromEntries(EXERCISE_IDS.map((id) => [id, 0])) as Record<ExerciseId, number>
}

export type { Exercise, ExerciseId, Strictness, Measurement, FramingCheck, CameraView } from './types'
