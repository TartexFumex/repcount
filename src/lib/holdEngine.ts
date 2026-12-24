/**
 * HoldEngine glues a hold definition and a HoldTimer, like SetEngine does
 * for repetitions. Called on every video frame; pure and unit-testable.
 */
import type { FramingCheck, Strictness } from './exercises'
import { HOLDS } from './holds/definitions'
import type { HoldCheck, HoldId } from './holds/types'
import { HoldTimer, type HoldEvent, type HoldState } from './holdTimer'
import type { Landmark } from './landmarks'

export interface HoldFrameResult {
  personDetected: boolean
  framing: FramingCheck
  /** Criteria of this frame, null when the landmarks are not usable. */
  check: HoldCheck | null
  /** Set when a hold just ended on this frame. */
  event: HoldEvent | null
  timer: HoldState
}

export class HoldEngine {
  readonly holdId: HoldId
  private strictness: Strictness
  private readonly timer = new HoldTimer()

  constructor(holdId: HoldId, strictness: Strictness = 'normal') {
    this.holdId = holdId
    this.strictness = strictness
  }

  /**
   * @param timing false during setup/countdown/pause: evaluate but do not
   *   time. A hold in progress is closed, so a pause is never part of it.
   */
  process(landmarks: readonly Landmark[] | null, t: number, aspect: number, timing = true): HoldFrameResult {
    const hold = HOLDS[this.holdId]
    if (!landmarks || landmarks.length === 0) {
      const event = timing ? this.timer.update(t, false) : this.timer.stop()
      return { personDetected: false, framing: { ok: false, missing: [] }, check: null, event, timer: this.timer.state }
    }
    const framing = hold.checkFraming(landmarks)
    const check = hold.evaluate(landmarks, aspect, this.strictness)
    const event = timing ? this.timer.update(t, check?.inPosition ?? false) : this.timer.stop()
    return { personDetected: true, framing, check, event, timer: this.timer.state }
  }

  /** Ends the set, closing the hold in progress. */
  stop(): HoldEvent | null {
    return this.timer.stop()
  }

  get events(): readonly HoldEvent[] {
    return this.timer.events
  }

  get state(): HoldState {
    return this.timer.state
  }

  setStrictness(strictness: Strictness): void {
    this.strictness = strictness
  }

  reset(): void {
    this.timer.reset()
  }
}
