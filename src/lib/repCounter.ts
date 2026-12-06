/**
 * Generic repetition counter based on a hysteresis state machine.
 *
 * Every supported exercise is reduced to one scalar signal that is HIGH at
 * rest and LOW at the hardest point of the movement (for instance the elbow
 * angle during a push-up: about 170° arms straight, about 80° at the bottom).
 *
 *   value
 *    170 ─┐        ┌──────┐        ┌───  rest
 *         │        │      │        │
 *    150 ─┼────────┼──────┼────────┼───  restAbove   (back to rest => rep done)
 *         │        │      │        │
 *    100 ─┼──┐  ┌──┼──────┼──┐  ┌──┼───  peakBelow   (deep enough => peak reached)
 *     80 ─┘  └──┘          └──┘
 *
 * A repetition is counted only after the signal goes below `peakBelow` AND
 * comes back above `restAbove`. The gap between both thresholds is a dead
 * zone: jitter around a single threshold can never produce double counts.
 *
 * Attempts that start going down but never reach the peak are reported as
 * rejected reps (reason "depth") so the user knows why they did not count.
 */

/** Thresholds of the state machine, in the unit of the signal (degrees). */
export interface CounterThresholds {
  /** The signal must come back above this value to finish a repetition. */
  restAbove: number
  /** The signal must go below this value for the repetition to be deep enough. */
  peakBelow: number
  /** A descent below `restAbove - attemptMargin` is considered a rep attempt. */
  attemptMargin: number
  /** Repetitions faster than this are rejected as noise or bouncing. */
  minRepMs: number
}

export const DEFAULT_THRESHOLDS: CounterThresholds = {
  restAbove: 150,
  peakBelow: 100,
  attemptMargin: 15,
  minRepMs: 400,
}

/** One measurement fed to the counter. */
export interface CounterSample {
  /** Timestamp in milliseconds. */
  t: number
  /** Smoothed signal value (usually an angle in degrees). */
  value: number
  /**
   * Extra condition required at the peak (e.g. chin above the bar for a
   * pull-up). Defaults to true when omitted.
   */
  peakOk?: boolean
  /**
   * Whether the body posture is acceptable on this frame (e.g. straight body
   * during a push-up). A single bad frame during a rep rejects the rep.
   * Defaults to true when omitted.
   */
  formOk?: boolean
}

/** Why an attempt was not counted. */
export type RejectReason = 'depth' | 'form' | 'tooFast'

/** Result of a finished attempt, valid or not. */
export interface RepEvent {
  /** true if the repetition was counted. */
  counted: boolean
  /** Reason of the rejection, only when `counted` is false. */
  reason?: RejectReason
  /** Number of valid repetitions after this event. */
  count: number
  /** Lowest signal value reached during the attempt (depth). */
  minValue: number
  /** Duration of the attempt in milliseconds. */
  durationMs: number
  /** Timestamp at which the attempt ended. */
  t: number
}

/** Internal phase of the state machine. */
export type CounterPhase = 'rest' | 'descending' | 'peak'

export class RepCounter {
  private thresholds: CounterThresholds
  private phase: CounterPhase = 'rest'
  private count = 0
  private attemptStart = 0
  private attemptMin = Number.POSITIVE_INFINITY
  private formFailed = false
  private readonly history: RepEvent[] = []

  constructor(thresholds: Partial<CounterThresholds> = {}) {
    this.thresholds = { ...DEFAULT_THRESHOLDS, ...thresholds }
    if (this.thresholds.peakBelow >= this.thresholds.restAbove) {
      throw new RangeError('peakBelow must be lower than restAbove')
    }
  }

  /** Current number of valid repetitions. */
  get reps(): number {
    return this.count
  }

  /** Current phase, useful to display "up" / "down" in the UI. */
  get currentPhase(): CounterPhase {
    return this.phase
  }

  /** Every finished attempt since the last reset, oldest first. */
  get events(): readonly RepEvent[] {
    return this.history
  }

  /** Active thresholds. */
  get config(): Readonly<CounterThresholds> {
    return this.thresholds
  }

  /**
   * Feeds one sample. Returns a RepEvent when an attempt just finished
   * (counted or rejected), null otherwise.
   */
  update(sample: CounterSample): RepEvent | null {
    const { value, t } = sample
    if (!Number.isFinite(value)) return null
    const peakOk = sample.peakOk ?? true
    const formOk = sample.formOk ?? true
    const { restAbove, peakBelow, attemptMargin } = this.thresholds

    switch (this.phase) {
      case 'rest':
        if (value < restAbove - attemptMargin) {
          // The person started to go down: open a new attempt.
          this.phase = 'descending'
          this.attemptStart = t
          this.attemptMin = value
          this.formFailed = !formOk
          if (value < peakBelow && peakOk) this.phase = 'peak'
        }
        return null

      case 'descending':
      case 'peak':
        this.attemptMin = Math.min(this.attemptMin, value)
        if (!formOk) this.formFailed = true
        if (this.phase === 'descending' && value < peakBelow && peakOk) {
          this.phase = 'peak'
        }
        if (value > restAbove) return this.finishAttempt(t)
        return null
    }
  }

  /** Closes the current attempt and decides whether it counts. */
  private finishAttempt(t: number): RepEvent {
    const durationMs = t - this.attemptStart
    let reason: RejectReason | undefined
    if (this.phase !== 'peak') reason = 'depth'
    else if (this.formFailed) reason = 'form'
    else if (durationMs < this.thresholds.minRepMs) reason = 'tooFast'

    if (!reason) this.count += 1
    const event: RepEvent = {
      counted: !reason,
      reason,
      count: this.count,
      minValue: this.attemptMin,
      durationMs,
      t,
    }
    this.history.push(event)
    this.phase = 'rest'
    this.attemptMin = Number.POSITIVE_INFINITY
    this.formFailed = false
    return event
  }

  /** Changes the thresholds without losing the count (e.g. settings change). */
  setThresholds(thresholds: Partial<CounterThresholds>): void {
    this.thresholds = { ...this.thresholds, ...thresholds }
  }

  /** Back to zero, e.g. when a new set starts. */
  reset(): void {
    this.phase = 'rest'
    this.count = 0
    this.attemptMin = Number.POSITIVE_INFINITY
    this.formFailed = false
    this.history.length = 0
  }
}
