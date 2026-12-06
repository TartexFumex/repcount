/**
 * State machine of a workout screen, written as a pure reducer.
 *
 *   setup ──ready──▶ countdown ──(0 s)──▶ active ◀──pause/resume──▶ paused
 *     ▲                 │cancel              │finish                  │finish
 *     └─────────────────┘                    ▼                        │
 *                  countdown ◀──(0 s|skip)── rest ◀──rest── summary ◀──┘
 *                         ▲                                 │
 *                         └────────────nextNow──────────────┘
 *
 * Timers are driven from the outside with `tick` actions (one per second),
 * which makes the whole flow testable without fake timers.
 */
import type { SetStats } from './setStats'

export type SessionPhase = 'setup' | 'countdown' | 'active' | 'paused' | 'summary' | 'rest'

export interface SessionState {
  phase: SessionPhase
  /** Current set number, starting at 1. */
  setNumber: number
  /** Seconds left in the countdown or the rest. */
  remaining: number
  /** Countdown length configured by the user. */
  countdownSeconds: number
  /** Timestamp (ms) when counting started for the current set. */
  setStartedAt: number
  /** Total time spent paused during the current set (ms). */
  pausedMs: number
  /** Timestamp (ms) of the current pause, if any. */
  pausedAt: number | null
  /** Statistics of the last finished set. */
  lastStats: SetStats | null
}

export type SessionAction =
  | { type: 'ready'; now: number }
  | { type: 'cancel' }
  | { type: 'tick'; now: number }
  | { type: 'pause'; now: number }
  | { type: 'resume'; now: number }
  | { type: 'finish'; stats: SetStats }
  | { type: 'rest'; seconds: number; now: number }
  | { type: 'nextNow'; now: number }
  | { type: 'skipRest'; now: number }

export function initialSession(countdownSeconds: number): SessionState {
  return {
    phase: 'setup',
    setNumber: 1,
    remaining: 0,
    countdownSeconds,
    setStartedAt: 0,
    pausedMs: 0,
    pausedAt: null,
    lastStats: null,
  }
}

/** Enters the countdown, or directly the active phase if it lasts 0 s. */
function startCountdown(state: SessionState, now: number): SessionState {
  if (state.countdownSeconds <= 0) return begin(state, now)
  return { ...state, phase: 'countdown', remaining: state.countdownSeconds }
}

function begin(state: SessionState, now: number): SessionState {
  return { ...state, phase: 'active', remaining: 0, setStartedAt: now, pausedMs: 0, pausedAt: null }
}

export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case 'ready':
      return state.phase === 'setup' ? startCountdown(state, action.now) : state

    case 'cancel':
      return state.phase === 'countdown' ? { ...state, phase: 'setup', remaining: 0 } : state

    case 'tick':
      if (state.phase === 'countdown') {
        return state.remaining <= 1 ? begin(state, action.now) : { ...state, remaining: state.remaining - 1 }
      }
      if (state.phase === 'rest') {
        return state.remaining <= 1 ? startCountdown(state, action.now) : { ...state, remaining: state.remaining - 1 }
      }
      return state

    case 'pause':
      return state.phase === 'active' ? { ...state, phase: 'paused', pausedAt: action.now } : state

    case 'resume':
      if (state.phase !== 'paused' || state.pausedAt === null) return state
      return { ...state, phase: 'active', pausedMs: state.pausedMs + (action.now - state.pausedAt), pausedAt: null }

    case 'finish':
      if (state.phase !== 'active' && state.phase !== 'paused') return state
      return { ...state, phase: 'summary', lastStats: action.stats, pausedAt: null }

    case 'rest': {
      if (state.phase !== 'summary') return state
      const next = { ...state, setNumber: state.setNumber + 1 }
      if (action.seconds <= 0) return startCountdown(next, action.now)
      return { ...next, phase: 'rest', remaining: action.seconds }
    }

    case 'skipRest':
      return state.phase === 'rest' ? startCountdown(state, action.now) : state

    case 'nextNow':
      return state.phase === 'summary' ? startCountdown({ ...state, setNumber: state.setNumber + 1 }, action.now) : state
  }
}

/** Active duration of the current set (excludes pauses). */
export function activeDuration(state: SessionState, now: number): number {
  const pausedNow = state.pausedAt !== null ? now - state.pausedAt : 0
  return Math.max(0, now - state.setStartedAt - state.pausedMs - pausedNow)
}
