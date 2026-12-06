import { describe, expect, it } from 'vitest'
import type { RepEvent } from './repCounter'
import { computeSetStats, formatDuration } from './setStats'

const rep = (minValue: number, durationMs = 2000): RepEvent => ({ counted: true, count: 0, minValue, durationMs, t: 0 })
const miss = (reason: RepEvent['reason'], minValue = 120): RepEvent => ({
  counted: false,
  reason,
  count: 0,
  minValue,
  durationMs: 1500,
  t: 0,
})

describe('computeSetStats', () => {
  it('summarises valid and rejected attempts', () => {
    const stats = computeSetStats([rep(80, 2000), rep(90, 3000), miss('depth', 118.4), miss('form'), miss('tooFast')], 46_000)
    expect(stats).toMatchObject({
      reps: 2,
      rejected: 3,
      rejectedByReason: { depth: 1, form: 1, tooFast: 1 },
      rejectedDepths: [118],
      durationMs: 46_000,
      avgRepMs: 2500,
      avgDepth: 85,
      bestDepth: 80,
    })
  })

  it('handles an empty set', () => {
    const stats = computeSetStats([], 5000)
    expect(stats.reps).toBe(0)
    expect(stats.rejected).toBe(0)
    expect(stats.avgRepMs).toBeNaN()
    expect(stats.avgDepth).toBeNaN()
    expect(stats.bestDepth).toBeNaN()
  })

  it('never reports a negative duration', () => {
    expect(computeSetStats([], -10).durationMs).toBe(0)
  })
})

describe('formatDuration', () => {
  it.each([
    [0, '0:00'],
    [999, '0:01'],
    [46_000, '0:46'],
    [90_000, '1:30'],
    [3_600_000, '60:00'],
    [-5, '0:00'],
    [Number.NaN, '0:00'],
  ])('formats %d ms as %s', (ms, text) => {
    expect(formatDuration(ms)).toBe(text)
  })
})
