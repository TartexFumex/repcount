/**
 * Times static holds from a per-frame "in position" flag.
 *
 *   in position  ─┐ ┌────────────────── ─ ─────────┐
 *                 └─┘                   ^ short loss└──────────
 *                   |<- confirm ->|     (≤ graceMs: ignored)
 *                   hold starts here (backdated)      hold ends at the last
 *                                                     in-position frame
 *
 * - A hold starts after `confirmMs` of continuous position (so a body
 *   passing through the position does not count) and is backdated to the
 *   first frame in position.
 * - Short detection losses (≤ `graceMs`) do not break a hold: pose
 *   estimation sometimes misses a frame.
 * - A longer gap without any frame at all (app in the background) ends the
 *   hold: nobody knows what happened meanwhile.
 * - Holds shorter than `minHoldMs` are discarded.
 */

export interface HoldTimerOptions {
  confirmMs: number
  graceMs: number
  minHoldMs: number
}

export const DEFAULT_HOLD_OPTIONS: HoldTimerOptions = { confirmMs: 500, graceMs: 400, minHoldMs: 1000 }

/**
 * Longest accepted time between two frames. Larger than `graceMs` so that a
 * slow phone (a few frames per second) can still time holds.
 */
export const MAX_FRAME_GAP_MS = 1000

/** A finished hold. */
export interface HoldEvent {
  durationMs: number
  /** Start and end timestamps of the hold. */
  start: number
  end: number
}

export interface HoldState {
  /** A hold is currently being timed. */
  holding: boolean
  /** Duration of the current hold (0 when not holding). */
  currentMs: number
  /** Longest finished or current hold of the set. */
  bestMs: number
  /** Sum of all holds of the set, including the current one. */
  totalMs: number
  /** Number of finished holds. */
  holds: number
}

export class HoldTimer {
  private readonly options: HoldTimerOptions
  /** First frame of the current run of in-position frames. */
  private candidateStart: number | null = null
  /** Start of the confirmed hold. */
  private holdStart: number | null = null
  /** Last frame seen in position. */
  private lastInPosition = 0
  private lastT = 0
  private readonly finished: HoldEvent[] = []

  constructor(options: Partial<HoldTimerOptions> = {}) {
    this.options = { ...DEFAULT_HOLD_OPTIONS, ...options }
  }

  /** Feeds one frame. Returns a HoldEvent when a hold just ended. */
  update(t: number, inPosition: boolean): HoldEvent | null {
    const { confirmMs, graceMs } = this.options
    // No frame for too long: end the hold where it was last seen.
    const interrupted = this.candidateStart !== null && t - this.lastT > MAX_FRAME_GAP_MS ? this.stop() : null
    this.lastT = t

    if (inPosition) {
      if (this.candidateStart === null) this.candidateStart = t
      this.lastInPosition = t
      if (this.holdStart === null && t - this.candidateStart >= confirmMs) this.holdStart = this.candidateStart
      return interrupted
    }

    // Out of position: tolerate a short loss, then close the hold.
    if (this.candidateStart !== null && t - this.lastInPosition > graceMs) {
      const event = this.holdStart !== null ? this.close(this.lastInPosition) : null
      this.candidateStart = null
      this.holdStart = null
      return event
    }
    return interrupted
  }

  /** Ends the set: closes the hold in progress, if any. */
  stop(): HoldEvent | null {
    const event = this.holdStart !== null ? this.close(this.lastInPosition) : null
    this.candidateStart = null
    this.holdStart = null
    return event
  }

  private close(end: number): HoldEvent | null {
    const start = this.holdStart ?? end
    const durationMs = end - start
    if (durationMs < this.options.minHoldMs) return null
    const event = { durationMs, start, end }
    this.finished.push(event)
    return event
  }

  /** Finished holds of the set, oldest first. */
  get events(): readonly HoldEvent[] {
    return this.finished
  }

  /** Snapshot for the UI. */
  get state(): HoldState {
    const currentMs = this.holdStart !== null ? Math.max(0, this.lastT - this.holdStart) : 0
    const finishedBest = this.finished.reduce((best, e) => Math.max(best, e.durationMs), 0)
    const finishedTotal = this.finished.reduce((sum, e) => sum + e.durationMs, 0)
    return {
      holding: this.holdStart !== null,
      currentMs,
      bestMs: Math.max(finishedBest, currentMs),
      totalMs: finishedTotal + currentMs,
      holds: this.finished.length,
    }
  }

  reset(): void {
    this.candidateStart = null
    this.holdStart = null
    this.lastInPosition = 0
    this.lastT = 0
    this.finished.length = 0
  }
}
