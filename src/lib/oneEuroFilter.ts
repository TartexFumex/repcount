/**
 * One Euro filter: an adaptive low-pass filter for noisy real-time signals.
 *
 * It smooths strongly when the signal moves slowly (removing landmark jitter
 * while you hold a position) and lets fast movements through with little lag
 * (so a quick push-up is not "rounded off").
 *
 * Reference: Casiez, Roussel & Vogel, "1€ Filter: A Simple Speed-based
 * Low-pass Filter for Noisy Input in Interactive Systems", CHI 2012.
 */
export interface OneEuroOptions {
  /** Minimum cutoff frequency in Hz. Lower = smoother when still. */
  minCutoff: number
  /** Speed coefficient. Higher = less lag on fast movements. */
  beta: number
  /** Cutoff frequency in Hz used to smooth the derivative. */
  dCutoff: number
}

export const DEFAULT_ONE_EURO: OneEuroOptions = { minCutoff: 1.0, beta: 0.02, dCutoff: 1.0 }

/** Smoothing factor of an exponential filter for a cutoff and a time step. */
function alpha(cutoff: number, dtSeconds: number): number {
  const tau = 1 / (2 * Math.PI * cutoff)
  return 1 / (1 + tau / dtSeconds)
}

export class OneEuroFilter {
  private readonly options: OneEuroOptions
  private prevValue: number | null = null
  private prevDerivative = 0
  private prevTime: number | null = null

  constructor(options: Partial<OneEuroOptions> = {}) {
    this.options = { ...DEFAULT_ONE_EURO, ...options }
  }

  /**
   * Feeds a new sample and returns the filtered value.
   * @param value raw measurement
   * @param timeMs timestamp of the measurement in milliseconds
   */
  filter(value: number, timeMs: number): number {
    if (this.prevValue === null || this.prevTime === null || !Number.isFinite(this.prevValue)) {
      this.prevValue = value
      this.prevTime = timeMs
      return value
    }
    // Guard against identical or out-of-order timestamps.
    const dt = Math.max((timeMs - this.prevTime) / 1000, 1e-3)
    const { minCutoff, beta, dCutoff } = this.options

    // 1. Smooth the speed of the signal.
    const rawDerivative = (value - this.prevValue) / dt
    const aD = alpha(dCutoff, dt)
    const derivative = aD * rawDerivative + (1 - aD) * this.prevDerivative

    // 2. The faster the signal moves, the higher the cutoff (less smoothing).
    const cutoff = minCutoff + beta * Math.abs(derivative)
    const a = alpha(cutoff, dt)
    const filtered = a * value + (1 - a) * this.prevValue

    this.prevValue = filtered
    this.prevDerivative = derivative
    this.prevTime = timeMs
    return filtered
  }

  /** Forgets the history, e.g. after the person left the frame. */
  reset(): void {
    this.prevValue = null
    this.prevDerivative = 0
    this.prevTime = null
  }
}
