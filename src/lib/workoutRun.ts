/**
 * Playing a workout, written as a pure reducer driven by one `tick` action
 * per second (like lib/sessionFlow, which handles a single camera set).
 *
 *   ready ──(0 s)──▶ work ──next──▶ rest ──(0 s|next)──▶ work … ──▶ done
 *
 * `ready` is a short countdown, only used when no rest leaves time to get in
 * position. Steps followed by the camera go straight to `work`: their screen
 * has its own countdown, once the person is correctly framed.
 */
import { cameraFor, type Workout, type WorkoutStep } from './workouts'

export type RunPhase = 'ready' | 'work' | 'rest' | 'done'

/** One step of the unrolled workout. */
export interface RunStep extends WorkoutStep {
  /** Round it belongs to, starting at 1. */
  round: number
}

export interface RunState {
  steps: RunStep[]
  index: number
  phase: RunPhase
  /** Seconds left in the countdown, the timed step or the rest. */
  remaining: number
  paused: boolean
  /** Whether the camera is used for the steps it understands. */
  camera: boolean
  /** Steps actually done, skipped ones excluded. */
  done: WorkoutStep[]
}

export type RunAction =
  | { type: 'tick' }
  /** Leaves the current phase. A step is only recorded when it was `completed`. */
  | { type: 'next'; completed?: boolean }
  | { type: 'extend'; seconds: number }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'camera'; on: boolean }

/** Countdown used when a step starts without a rest before it. */
export const READY_SECONDS = 3

/** Repeats the steps for every round; the last step of a round gets the rest between rounds. */
export function unroll({ steps, rounds, roundRest }: Pick<Workout, 'steps' | 'rounds' | 'roundRest'>): RunStep[] {
  return Array.from({ length: rounds }, (_, r) =>
    steps.map((step, i) => ({ ...step, round: r + 1, rest: i === steps.length - 1 ? roundRest : step.rest })),
  ).flat()
}

/** Enters step `index`, after a countdown of `ready` seconds. */
function enter(state: RunState, index: number, ready: number): RunState {
  const step = state.steps[index]
  if (!step) return { ...state, phase: 'done', remaining: 0, paused: false }
  if (cameraFor(step, state.camera)) return { ...state, index, phase: 'work', remaining: 0, paused: false }
  if (ready > 0) return { ...state, index, phase: 'ready', remaining: ready, paused: false }
  return { ...state, index, phase: 'work', remaining: step.unit === 'seconds' ? step.amount : 0, paused: false }
}

export function initialRun({ workout, countdown }: { workout: Workout; countdown: number }): RunState {
  const state: RunState = {
    steps: unroll(workout),
    index: 0,
    phase: 'ready',
    remaining: 0,
    paused: false,
    camera: workout.camera,
    done: [],
  }
  return enter(state, 0, countdown)
}

function next(state: RunState, completed: boolean): RunState {
  const step = state.steps[state.index]
  switch (state.phase) {
    case 'ready':
      return enter(state, state.index, 0)
    case 'rest':
      return enter(state, state.index + 1, 0)
    case 'work': {
      const { exercise, unit, amount, rest } = step
      const after = completed ? { ...state, done: [...state.done, { exercise, unit, amount, rest }] } : state
      // No rest after the very last step: the workout is over.
      if (rest > 0 && state.index < state.steps.length - 1) return { ...after, phase: 'rest', remaining: rest, paused: false }
      return enter(after, state.index + 1, READY_SECONDS)
    }
    case 'done':
      return state
  }
}

export function runReducer(state: RunState, action: RunAction): RunState {
  const step = state.steps[state.index]
  switch (action.type) {
    case 'tick': {
      // Counted reps have no clock, and camera steps have their own.
      const timed = state.phase === 'ready' || state.phase === 'rest' || (state.phase === 'work' && step.unit === 'seconds')
      if (!timed || state.paused || (state.phase === 'work' && cameraFor(step, state.camera))) return state
      return state.remaining <= 1 ? next(state, true) : { ...state, remaining: state.remaining - 1 }
    }
    case 'next':
      return next(state, action.completed ?? false)
    case 'extend':
      return state.phase === 'rest' ? { ...state, remaining: state.remaining + action.seconds } : state
    case 'pause':
      return state.phase === 'done' ? state : { ...state, paused: true }
    case 'resume':
      return { ...state, paused: false }
    case 'camera': {
      const changed = { ...state, camera: action.on }
      // Restart the current step when the way it is followed changes.
      const affected = state.phase === 'ready' || state.phase === 'work'
      return affected && cameraFor(step, true) && action.on !== state.camera ? enter(changed, state.index, READY_SECONDS) : changed
    }
  }
}
