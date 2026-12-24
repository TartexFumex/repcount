/**
 * Decides when a set is over because nothing happens any more, so the user
 * does not have to walk to the phone to finish it.
 *
 * The clock starts at the last activity (a counted rep, or the end of a hold)
 * and is only armed once there has been one: a set never ends before it has
 * really begun. Rejected attempts are deliberately not an activity, because
 * standing up and walking away can look like one.
 */

/** The last seconds before the end are signalled, one warning per second. */
export const IDLE_WARNING_SECONDS = 3

export interface IdleState {
  /** Whole seconds left when the end is near, null otherwise. */
  secondsLeft: number | null
  /** True on the first frame of each warning second (time to beep). */
  warn: boolean
  /** Time of the last activity once the limit is reached: the set ended there. */
  endedAt: number | null
}

const QUIET: IdleState = { secondsLeft: null, warn: false, endedAt: null }

export class IdleWatch {
  private lastActivity: number | null = null
  private lastWarning: number | null = null

  /** Something happened at time `t` (ms): restart the clock. */
  activity(t: number): void {
    this.lastActivity = t
    this.lastWarning = null
  }

  /** Restarts the clock after a pause, unless nothing was done yet. */
  resume(t: number): void {
    if (this.lastActivity !== null) this.activity(t)
  }

  /** @param limitSeconds idle time that ends the set, 0 = never */
  check(now: number, limitSeconds: number): IdleState {
    if (this.lastActivity === null || limitSeconds <= 0) return QUIET
    const leftMs = limitSeconds * 1000 - (now - this.lastActivity)
    if (leftMs <= 0) return { secondsLeft: 0, warn: false, endedAt: this.lastActivity }
    const secondsLeft = Math.ceil(leftMs / 1000)
    if (secondsLeft > IDLE_WARNING_SECONDS) return QUIET
    const warn = secondsLeft !== this.lastWarning
    this.lastWarning = secondsLeft
    return { secondsLeft, warn, endedAt: null }
  }

  /** Back to an unarmed clock, for a new set. */
  reset(): void {
    this.lastActivity = null
    this.lastWarning = null
  }
}
