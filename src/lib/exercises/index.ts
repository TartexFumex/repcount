/** Registry of the supported exercises. */
import { pullup } from './pullup'
import { pushup } from './pushup'
import { situp } from './situp'
import type { Exercise, ExerciseId } from './types'

export const EXERCISES: Record<ExerciseId, Exercise> = { pushup, situp, pullup }

/** Display order on the home screen. */
export const EXERCISE_IDS: readonly ExerciseId[] = ['pushup', 'situp', 'pullup']

/** Type guard for values coming from the URL or storage. */
export function isExerciseId(value: unknown): value is ExerciseId {
  return typeof value === 'string' && value in EXERCISES
}

export type { Exercise, ExerciseId, Strictness, Measurement, FramingCheck, CameraView } from './types'
