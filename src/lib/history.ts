/**
 * Pure functions that aggregate the stored sets for the Home and History
 * screens. Dates are handled in the phone's local time zone.
 */
import type { SetRecord } from './db'
import type { ExerciseId } from './exercises'

const DAY_MS = 24 * 60 * 60 * 1000

/** Local midnight of the day containing `time`. */
export function startOfDay(time: number): number {
  const d = new Date(time)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** Local midnight of the Monday of the week containing `time`. */
export function startOfWeek(time: number): number {
  const d = new Date(startOfDay(time))
  const offset = (d.getDay() + 6) % 7 // Monday = 0 … Sunday = 6
  d.setDate(d.getDate() - offset)
  return d.getTime()
}

/** Adds whole days in local time (safe across daylight-saving changes). */
export function addDays(time: number, days: number): number {
  const d = new Date(time)
  d.setDate(d.getDate() + days)
  return d.getTime()
}

/** Total reps per exercise for the day containing `now`. */
export function todayTotals(sets: readonly SetRecord[], now: number): Record<ExerciseId, number> {
  const from = startOfDay(now)
  const to = addDays(from, 1)
  const totals: Record<ExerciseId, number> = { pushup: 0, situp: 0, pullup: 0 }
  for (const s of sets) if (s.date >= from && s.date < to) totals[s.exercise] += s.reps
  return totals
}

/** One bar of the weekly chart. */
export interface DayTotal {
  /** Local midnight of the day. */
  day: number
  total: number
  isToday: boolean
}

/** Reps per day from Monday to Sunday of the current week. */
export function weekTotals(sets: readonly SetRecord[], now: number): DayTotal[] {
  const monday = startOfWeek(now)
  const today = startOfDay(now)
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(monday, i)
    const next = addDays(monday, i + 1)
    const total = sets.filter((s) => s.date >= day && s.date < next).reduce((sum, s) => sum + s.reps, 0)
    return { day, total, isToday: day === today }
  })
}

/** Sets of one exercise done during one workout. */
export interface WorkoutGroup {
  sessionId: string
  exercise: ExerciseId
  /** Date of the last set of the group. */
  date: number
  /** Reps of each set, in chronological order. */
  reps: number[]
  /** Ids of the sets, to delete the group. */
  ids: number[]
}

/** Groups sets by workout and exercise, most recent group first. */
export function groupWorkouts(sets: readonly SetRecord[]): WorkoutGroup[] {
  const groups = new Map<string, WorkoutGroup>()
  const chronological = sets.toSorted((a, b) => a.date - b.date)
  for (const s of chronological) {
    const key = `${s.sessionId}|${s.exercise}`
    let g = groups.get(key)
    if (!g) {
      g = { sessionId: s.sessionId, exercise: s.exercise, date: s.date, reps: [], ids: [] }
      groups.set(key, g)
    }
    g.reps.push(s.reps)
    if (s.id !== undefined) g.ids.push(s.id)
    g.date = Math.max(g.date, s.date)
  }
  return [...groups.values()].toSorted((a, b) => b.date - a.date)
}

/** Most recent workout group of an exercise, or null. */
export function lastWorkout(sets: readonly SetRecord[], exercise: ExerciseId): WorkoutGroup | null {
  return groupWorkouts(sets.filter((s) => s.exercise === exercise))[0] ?? null
}

/**
 * Compact description of the sets of a workout:
 * "3 × 20" when every set has the same reps, "20 + 18 + 15" otherwise.
 */
export function formatSets(reps: readonly number[]): string {
  if (reps.length === 0) return '0'
  if (reps.every((r) => r === reps[0])) return `${reps.length} × ${reps[0]}`
  return reps.join(' + ')
}

/** Best single set per exercise (0 when never done). */
export function records(sets: readonly SetRecord[]): Record<ExerciseId, number> {
  const best: Record<ExerciseId, number> = { pushup: 0, situp: 0, pullup: 0 }
  for (const s of sets) best[s.exercise] = Math.max(best[s.exercise], s.reps)
  return best
}

/** "today", "yesterday" or null when the date is older (caller formats it). */
export function relativeDay(date: number, now: number): 'today' | 'yesterday' | null {
  const diff = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS)
  if (diff === 0) return 'today'
  if (diff === 1) return 'yesterday'
  return null
}
