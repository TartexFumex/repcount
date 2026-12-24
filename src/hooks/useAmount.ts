/** Formats the amount of a step: "12 reps", "40 s", "1:30". */
import { useI18n } from '../i18n'
import { formatHold } from '../lib/activities'
import type { WorkoutStep } from '../lib/workouts'

export function useAmount(): (step: Pick<WorkoutStep, 'unit' | 'amount'>) => string {
  const { tn } = useI18n()
  return ({ unit, amount }) => (unit === 'seconds' ? formatHold(amount * 1000) : tn('workout.reps', amount))
}
