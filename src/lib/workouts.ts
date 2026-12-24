/**
 * Custom workouts: a list of steps (reps or seconds) separated by rests, the
 * whole being repeated for a number of rounds. Pure data and functions; they
 * are stored by lib/db and played by lib/workoutRun.
 */
import type { ActivityId } from './activities'
import { cameraActivity, isLibraryId, LIBRARY, type LibraryId, type Unit } from './library'

export interface WorkoutStep {
  exercise: LibraryId
  unit: Unit
  /** Number of reps, or duration in seconds. */
  amount: number
  /** Rest after the step, in seconds. The last step of a round uses the rest between rounds instead. */
  rest: number
}

export interface Workout {
  id: string
  name: string
  rounds: number
  /** Rest between two rounds, in seconds. */
  roundRest: number
  /** Let the camera count the steps it understands. */
  camera: boolean
  steps: WorkoutStep[]
  /** Creation date, epoch milliseconds: gives the order of the list. */
  createdAt: number
}

export const WORKOUT_LIMITS = {
  rounds: { min: 1, max: 20 },
  rest: { min: 0, max: 600 },
  reps: { min: 1, max: 500 },
  seconds: { min: 5, max: 1800 },
} as const

export const MAX_NAME_LENGTH = 40

/** Unique id of a workout or of a training session. */
export function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

/** A step with the usual amount of the exercise. */
export function defaultStep(exercise: LibraryId): WorkoutStep {
  const { unit, amount } = LIBRARY[exercise]
  return { exercise, unit, amount, rest: 30 }
}

/** The activity followed by the camera during a step, or null when it is done without it. */
export function cameraFor(step: Pick<WorkoutStep, 'exercise' | 'unit'>, camera: boolean): ActivityId | null {
  return camera ? cameraActivity(step.exercise, step.unit) : null
}

/**
 * Makes a camera screen play one step of a workout: it starts by itself once
 * the person is framed, ends at the target, and shows neither summary nor rest.
 */
export interface CameraStep {
  /** "Round 1 of 3", shown instead of the set number. */
  title: string
  /** Reps, or seconds for a hold. */
  target: number
  /** Groups the sets of the whole workout in the history. */
  sessionId: string
  /** `achieved` is false when nothing was counted. */
  onDone: (achieved: boolean) => void
  onWithoutCamera: () => void
}

/** Time the person must stay framed before the countdown starts by itself. */
export const AUTO_START_MS = 1500

// ---- Duration ------------------------------------------------------------------

/** Average duration of a rep, in seconds. */
const REP_SECONDS = { fast: 1.2, normal: 3, slow: 4 } as const

function stepSeconds({ exercise, unit, amount }: WorkoutStep): number {
  if (unit === 'seconds') return amount
  const { tempo, perLeg } = LIBRARY[exercise]
  return amount * REP_SECONDS[tempo ?? 'normal'] * (perLeg ? 2 : 1)
}

/** Estimated duration of a workout, in whole minutes (at least 1). */
export function estimateMinutes({ steps, rounds, roundRest }: Pick<Workout, 'steps' | 'rounds' | 'roundRest'>): number {
  const round = steps.reduce((sum, step, i) => sum + stepSeconds(step) + (i < steps.length - 1 ? step.rest : 0), 0)
  return Math.max(1, Math.round((round * rounds + roundRest * (rounds - 1)) / 60))
}

// ---- Validation -----------------------------------------------------------------

export function clamp(value: number, { min, max }: { min: number; max: number }): number {
  return Math.min(max, Math.max(min, Math.round(value)))
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

function parseStep(raw: unknown): WorkoutStep | null {
  if (!isRecord(raw) || !isLibraryId(raw.exercise) || !isNum(raw.amount)) return null
  if (raw.unit !== 'reps' && raw.unit !== 'seconds') return null
  return {
    exercise: raw.exercise,
    unit: raw.unit,
    amount: clamp(raw.amount, WORKOUT_LIMITS[raw.unit]),
    rest: isNum(raw.rest) ? clamp(raw.rest, WORKOUT_LIMITS.rest) : 0,
  }
}

/** Validates an imported workout; null when it cannot be used. */
export function parseWorkout(raw: unknown): Workout | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.name !== 'string' || !Array.isArray(raw.steps)) return null
  // Preset ids are reserved: an imported workout must not hide a built-in one.
  if (!raw.id || isPresetId(raw.id)) return null
  const steps = raw.steps.map(parseStep).filter((s): s is WorkoutStep => s !== null)
  if (steps.length === 0) return null
  return {
    id: raw.id,
    name: raw.name.trim().slice(0, MAX_NAME_LENGTH),
    rounds: isNum(raw.rounds) ? clamp(raw.rounds, WORKOUT_LIMITS.rounds) : 1,
    roundRest: isNum(raw.roundRest) ? clamp(raw.roundRest, WORKOUT_LIMITS.rest) : 0,
    camera: raw.camera === true,
    steps,
    createdAt: isNum(raw.createdAt) ? raw.createdAt : 0,
  }
}

// ---- Ready-made workouts ----------------------------------------------------------

export const LEVELS = ['beginner', 'intermediate', 'advanced'] as const
export type Level = (typeof LEVELS)[number]
export const FOCUSES = ['upper', 'legs', 'core', 'full', 'stretch'] as const
export type Focus = (typeof FOCUSES)[number]

export interface Preset {
  id: string
  focus: Focus
  /** Null when the workout suits every level. */
  level: Level | null
  rounds: number
  roundRest: number
  steps: WorkoutStep[]
}

/** [exercise, amount, rest]: presets always use the usual unit of the exercise. */
type PresetStep = readonly [LibraryId, amount: number, rest?: number]

function preset(focus: Focus, level: Level | null, rounds: number, roundRest: number, steps: readonly PresetStep[]): Preset {
  return {
    id: `preset-${focus}${level ? `-${level}` : ''}`,
    focus,
    level,
    rounds,
    roundRest,
    steps: steps.map(([exercise, amount, rest = 0]) => ({ exercise, unit: LIBRARY[exercise].unit, amount, rest })),
  }
}

export const PRESETS = [
  preset('upper', 'beginner', 3, 90, [['inclinepushup', 8, 45], ['superman', 10, 45], ['kneepushup', 6, 45], ['birddog', 10]]),
  preset('upper', 'intermediate', 4, 90, [['pushup', 12, 45], ['row', 10, 45], ['pikepushup', 8, 45], ['pullup', 5]]),
  preset('upper', 'advanced', 5, 120, [['pullup', 8, 60], ['dip', 10, 60], ['declinepushup', 15, 60], ['negpullup', 4]]),
  preset('legs', 'beginner', 3, 60, [['squat', 10, 40], ['bridge', 12, 40], ['calfraise', 15, 40], ['wallsit', 20]]),
  preset('legs', 'intermediate', 4, 75, [['squat', 20, 30], ['reverselunge', 10, 30], ['legbridge', 10, 30], ['wallsit', 45]]),
  preset('legs', 'advanced', 4, 90, [['jumpsquat', 12, 45], ['splitsquat', 12, 45], ['jumplunge', 16, 45], ['deadlift1', 10]]),
  preset('core', 'beginner', 3, 45, [['crunch', 12, 30], ['deadbug', 8, 30], ['plank', 20]]),
  preset('core', 'intermediate', 3, 60, [['plank', 45, 20], ['legraise', 12, 30], ['sideplank', 60, 20], ['bicycle', 24]]),
  preset('core', 'advanced', 4, 60, [['hollow', 40, 20], ['kneeraise', 12, 40], ['situp', 25, 30], ['lsit', 15]]),
  preset('full', 'beginner', 3, 60, [['squat', 10, 30], ['kneepushup', 8, 30], ['bridge', 12, 30], ['plank', 20]]),
  preset('full', 'intermediate', 4, 75, [['jumpingjack', 30, 20], ['pushup', 12, 30], ['squat', 20, 30], ['climber', 30]]),
  preset('full', 'advanced', 5, 90, [['burpee', 12, 30], ['pullup', 8, 45], ['jumpsquat', 15, 30], ['pushup', 20]]),
  preset('stretch', null, 1, 0, [['forwardfold', 40, 10], ['hipflexor', 60, 10], ['downdog', 40, 10], ['cobra', 30, 10], ['childpose', 60]]),
]

export function isPresetId(id: string): boolean {
  return id.startsWith('preset-')
}

/** Presets for a part of the body and a level. */
export function findPresets(focus: Focus, level: Level): Preset[] {
  return PRESETS.filter((p) => p.focus === focus && (p.level === null || p.level === level))
}

/** Turns a preset into a workout that can be played, or edited as a copy. */
export function presetToWorkout({ id, rounds, roundRest, steps }: Preset, name: string): Workout {
  return { id, name, rounds, roundRest, camera: false, steps: steps.map((s) => ({ ...s })), createdAt: 0 }
}
