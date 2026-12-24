import { describe, expect, it } from 'vitest'
import { cycle, seededRandom } from '../test/poses'
import { DEFAULT_THRESHOLDS, FORM_GRACE_MS, RepCounter, type CounterSample, type RepEvent } from './repCounter'

/** Feeds [t, value] pairs and returns the finished attempts. */
function run(counter: RepCounter, samples: Array<[number, number]>, extra: Partial<CounterSample> = {}): RepEvent[] {
  const events: RepEvent[] = []
  for (const [t, value] of samples) {
    const e = counter.update({ t, value, ...extra })
    if (e) events.push(e)
  }
  return events
}

describe('RepCounter', () => {
  it('starts at zero in the rest phase', () => {
    const c = new RepCounter()
    expect(c.reps).toBe(0)
    expect(c.currentPhase).toBe('rest')
    expect(c.events).toHaveLength(0)
  })

  it.each([1, 3, 10, 25])('counts %i full repetitions', (n) => {
    const c = new RepCounter()
    const events = run(c, cycle(n, { high: 170, low: 80 }))
    expect(c.reps).toBe(n)
    expect(events.every((e) => e.counted)).toBe(true)
    expect(events.map((e) => e.count)).toEqual(Array.from({ length: n }, (_, i) => i + 1))
  })

  it('reports the depth and duration of each repetition', () => {
    const c = new RepCounter()
    const [event] = run(c, cycle(1, { high: 170, low: 85, periodMs: 2000 }))
    expect(event.minValue).toBeCloseTo(85, 0)
    expect(event.durationMs).toBeGreaterThan(800)
    expect(event.durationMs).toBeLessThan(2000)
  })

  it('does not count jitter inside the dead zone', () => {
    const c = new RepCounter()
    const random = seededRandom(1)
    for (let t = 0; t < 10_000; t += 33) {
      // Oscillates between 105° and 145°: never below 100, never above 150.
      expect(c.update({ t, value: 125 + (random() - 0.5) * 40 })).toBeNull()
    }
    expect(c.reps).toBe(0)
  })

  it('does not double count when the angle trembles around a threshold', () => {
    const c = new RepCounter()
    const samples: Array<[number, number]> = []
    let t = 0
    for (const v of [170, 130, 101, 99, 101, 98, 102, 99, 120, 149, 151, 149, 152, 170]) {
      samples.push([t, v])
      t += 100
    }
    run(c, samples)
    expect(c.reps).toBe(1)
  })

  it('rejects a shallow repetition with the reason "depth"', () => {
    const c = new RepCounter()
    const events = run(c, cycle(3, { high: 170, low: 80, lows: [80, 118, 82] }))
    expect(c.reps).toBe(2)
    expect(events.map((e) => e.counted)).toEqual([true, false, true])
    expect(events[1].reason).toBe('depth')
    expect(events[1].minValue).toBeCloseTo(118, 0)
  })

  it('ignores tiny movements that are not attempts', () => {
    const c = new RepCounter()
    // 170 -> 140 -> 170 stays above restAbove - attemptMargin (135).
    expect(run(c, cycle(3, { high: 170, low: 140 }))).toHaveLength(0)
  })

  it('rejects a repetition when the posture fails at the bottom of the movement', () => {
    const c = new RepCounter()
    for (const [t, value] of cycle(1, { high: 170, low: 80 })) c.update({ t, value, formOk: value > 100 })
    expect(c.reps).toBe(0)
    expect(c.events[0]).toMatchObject({ counted: false, reason: 'form' })
  })

  it('forgets a posture problem once the repetition is over', () => {
    const c = new RepCounter()
    const first = cycle(1, { high: 170, low: 80 })
    run(c, first, { formOk: false })
    const offset = first[first.length - 1][0] + 33
    run(
      c,
      cycle(1, { high: 170, low: 80 }).map(([t, v]) => [t + offset, v]),
    )
    expect(c.reps).toBe(1)
  })

  it('ignores isolated bad-posture frames', () => {
    const c = new RepCounter()
    // One misread frame out of 10, in the middle of every movement.
    cycle(10, { high: 170, low: 80 }).forEach(([t, value], i) => c.update({ t, value, formOk: i % 10 !== 0 }))
    expect(c.reps).toBe(10)
  })

  it('rejects bad posture only once it has lasted FORM_GRACE_MS in a row', () => {
    /** One rep whose posture is bad from 800 ms, for `badMs`. */
    const repWithBadForm = (badMs: number) => {
      const c = new RepCounter()
      for (let t = 0; t <= 2200; t += 20) {
        const value = 125 + 45 * Math.cos((2 * Math.PI * Math.min(t, 2000)) / 2000)
        c.update({ t, value, formOk: t < 800 || t > 800 + badMs })
      }
      return c.events[0]
    }
    expect(repWithBadForm(FORM_GRACE_MS - 20)).toMatchObject({ counted: true })
    expect(repWithBadForm(FORM_GRACE_MS)).toMatchObject({ counted: false, reason: 'form' })
  })

  it('can abort the attempt in progress without counting or rejecting it', () => {
    const c = new RepCounter()
    c.update({ t: 0, value: 170 })
    c.update({ t: 500, value: 80 })
    c.abortAttempt()
    expect(c.currentPhase).toBe('rest')
    c.update({ t: 1500, value: 170 })
    expect(c.events).toHaveLength(0)
  })

  it('rejects repetitions that are faster than minRepMs', () => {
    const c = new RepCounter({ minRepMs: 400 })
    const events = run(c, cycle(1, { high: 170, low: 80, periodMs: 300, fps: 60 }))
    expect(events[0]).toMatchObject({ counted: false, reason: 'tooFast' })
  })

  it('requires the peak condition (e.g. chin over the bar)', () => {
    const c = new RepCounter()
    run(c, cycle(2, { high: 170, low: 80 }), { peakOk: false })
    expect(c.reps).toBe(0)
    expect(c.events.every((e) => e.reason === 'depth')).toBe(true)
  })

  it('counts when the peak condition is met only at the bottom', () => {
    const c = new RepCounter()
    for (const [t, value] of cycle(2, { high: 170, low: 80 })) c.update({ t, value, peakOk: value < 90 })
    expect(c.reps).toBe(2)
  })

  it('enters the peak phase directly on a very fast first frame', () => {
    const c = new RepCounter()
    c.update({ t: 0, value: 170 })
    c.update({ t: 100, value: 80 })
    expect(c.currentPhase).toBe('peak')
    c.update({ t: 700, value: 170 })
    expect(c.reps).toBe(1)
  })

  it('goes through rest -> descending -> peak -> rest', () => {
    const c = new RepCounter()
    const phases: string[] = []
    for (const [t, v] of [[0, 170], [100, 130], [200, 90], [300, 120], [900, 160]] as const) {
      c.update({ t, value: v })
      phases.push(c.currentPhase)
    }
    expect(phases).toEqual(['rest', 'descending', 'peak', 'peak', 'rest'])
  })

  it('ignores NaN and infinite samples', () => {
    const c = new RepCounter()
    expect(c.update({ t: 0, value: Number.NaN })).toBeNull()
    expect(c.update({ t: 0, value: Number.POSITIVE_INFINITY })).toBeNull()
    expect(c.currentPhase).toBe('rest')
  })

  it('can be reset', () => {
    const c = new RepCounter()
    run(c, cycle(3, { high: 170, low: 80 }))
    c.reset()
    expect(c.reps).toBe(0)
    expect(c.events).toHaveLength(0)
    expect(c.currentPhase).toBe('rest')
  })

  it('keeps the count when thresholds change', () => {
    const c = new RepCounter()
    run(c, cycle(2, { high: 170, low: 95 }))
    expect(c.reps).toBe(2)
    c.setThresholds({ peakBelow: 90 })
    expect(c.config.peakBelow).toBe(90)
    run(c, cycle(1, { high: 170, low: 95 }).map(([t, v]) => [t + 10_000, v]))
    expect(c.reps).toBe(2)
  })

  it('uses sensible defaults and validates thresholds', () => {
    expect(new RepCounter().config).toEqual(DEFAULT_THRESHOLDS)
    expect(() => new RepCounter({ restAbove: 100, peakBelow: 120 })).toThrow(RangeError)
  })

  it('is robust to noisy signals (100 random seeds)', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const random = seededRandom(seed)
      const c = new RepCounter()
      // ±4° of noise on top of 8 clean push-ups.
      run(
        c,
        cycle(8, { high: 168, low: 78 }).map(([t, v]) => [t, v + (random() - 0.5) * 8]),
      )
      expect(c.reps, `seed ${seed}`).toBe(8)
    }
  })
})
