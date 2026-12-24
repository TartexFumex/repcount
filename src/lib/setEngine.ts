/**
 * SetEngine glues one exercise, a smoothing filter and a RepCounter together.
 *
 * The camera loop calls `process()` on every video frame with the detected
 * landmarks; the engine returns everything the UI needs to display. It holds
 * no reference to React, the DOM or MediaPipe, so it can be driven by
 * recorded landmark sequences in tests.
 */
import { EXERCISES, type ExerciseId, type FramingCheck, type Measurement, type Strictness } from './exercises'
import type { Landmark } from './landmarks'
import { OneEuroFilter } from './oneEuroFilter'
import { RepCounter, type CounterPhase, type RepEvent } from './repCounter'

/** Snapshot returned for every processed frame. */
export interface FrameResult {
  /** Whether a person is detected at all. */
  personDetected: boolean
  /** Framing check (which body parts are missing). */
  framing: FramingCheck
  /** Raw measurement, null if the landmarks were not usable. */
  measurement: Measurement | null
  /** Smoothed signal value, NaN when unknown. */
  smoothedValue: number
  /** Set when a repetition attempt just finished on this frame. */
  event: RepEvent | null
  /** Number of valid repetitions so far. */
  reps: number
  /** Current phase of the state machine. */
  phase: CounterPhase
}

/** If no usable landmark is seen for this long, the filter is reset. */
const LOST_TRACKING_MS = 1000

export class SetEngine {
  readonly exerciseId: ExerciseId
  private strictness: Strictness
  private readonly filter = new OneEuroFilter()
  private readonly counter: RepCounter
  private lastSeen = Number.NEGATIVE_INFINITY

  constructor(exerciseId: ExerciseId, strictness: Strictness = 'normal') {
    this.exerciseId = exerciseId
    this.strictness = strictness
    this.counter = new RepCounter(EXERCISES[exerciseId].thresholds(strictness))
  }

  get reps(): number {
    return this.counter.reps
  }

  get events(): readonly RepEvent[] {
    return this.counter.events
  }

  /**
   * Processes one frame.
   * @param landmarks landmarks of the first detected person, or null
   * @param t frame timestamp in milliseconds
   * @param aspect frame width / height
   * @param counting false during setup/countdown/pause: measure but do not count
   */
  process(landmarks: readonly Landmark[] | null, t: number, aspect: number, counting = true): FrameResult {
    const exercise = EXERCISES[this.exerciseId]
    // A rep interrupted by a pause must not be completed by standing up.
    if (!counting) this.counter.abortAttempt()
    if (!landmarks || landmarks.length === 0) {
      return this.result(false, { ok: false, missing: [] }, null, Number.NaN, null)
    }

    const framing = exercise.checkFraming(landmarks)
    const measurement = exercise.measure(landmarks, aspect, this.strictness)
    if (!measurement || !Number.isFinite(measurement.value)) {
      return this.result(true, framing, null, Number.NaN, null)
    }

    // After losing the person for a while, restart smoothing from scratch so
    // the filter does not interpolate between two unrelated positions.
    if (t - this.lastSeen > LOST_TRACKING_MS) this.filter.reset()
    this.lastSeen = t

    const smoothed = this.filter.filter(measurement.value, t)
    const event = counting
      ? this.counter.update({ t, value: smoothed, peakOk: measurement.peakOk, formOk: measurement.formOk })
      : null
    return this.result(true, framing, measurement, smoothed, event)
  }

  /** Applies a new strictness level (keeps the current count). */
  setStrictness(strictness: Strictness): void {
    this.strictness = strictness
    this.counter.setThresholds(EXERCISES[this.exerciseId].thresholds(strictness))
  }

  /** Starts a new set from zero. */
  reset(): void {
    this.counter.reset()
    this.filter.reset()
    this.lastSeen = Number.NEGATIVE_INFINITY
  }

  private result(
    personDetected: boolean,
    framing: FramingCheck,
    measurement: Measurement | null,
    smoothedValue: number,
    event: RepEvent | null,
  ): FrameResult {
    return {
      personDetected,
      framing,
      measurement,
      smoothedValue,
      event,
      reps: this.counter.reps,
      phase: this.counter.currentPhase,
    }
  }
}
