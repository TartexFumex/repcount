import { describe, expect, it } from 'vitest'
import { seededRandom } from '../test/poses'
import { OneEuroFilter } from './oneEuroFilter'

const variance = (xs: number[]) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length
  return xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length
}

describe('OneEuroFilter', () => {
  it('returns the first sample unchanged', () => {
    expect(new OneEuroFilter().filter(42, 0)).toBe(42)
  })

  it('keeps a constant signal constant', () => {
    const f = new OneEuroFilter()
    for (let t = 0; t < 1000; t += 33) expect(f.filter(120, t)).toBeCloseTo(120)
  })

  it('reduces jitter on a still signal', () => {
    const random = seededRandom(7)
    const f = new OneEuroFilter()
    const raw: number[] = []
    const out: number[] = []
    for (let i = 0; i < 300; i++) {
      const v = 150 + (random() - 0.5) * 10
      raw.push(v)
      out.push(f.filter(v, i * 33))
    }
    expect(variance(out.slice(30))).toBeLessThan(variance(raw.slice(30)) / 4)
  })

  it('follows a fast movement with little lag', () => {
    const f = new OneEuroFilter()
    let t = 0
    for (; t < 500; t += 33) f.filter(170, t)
    // A sudden drop to 80° (bottom of a push-up) is reached within ~300 ms.
    let value = 170
    for (let i = 0; i < 10; i++, t += 33) value = f.filter(80, t)
    expect(value).toBeLessThan(95)
  })

  it('handles identical and out-of-order timestamps without exploding', () => {
    const f = new OneEuroFilter()
    f.filter(100, 1000)
    expect(Number.isFinite(f.filter(110, 1000))).toBe(true)
    expect(Number.isFinite(f.filter(120, 900))).toBe(true)
  })

  it('forgets its history after reset', () => {
    const f = new OneEuroFilter()
    f.filter(10, 0)
    f.filter(10, 33)
    f.reset()
    expect(f.filter(170, 66)).toBe(170)
  })
})
