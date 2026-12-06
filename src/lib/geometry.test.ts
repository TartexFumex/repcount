import { describe, expect, it } from 'vitest'
import { angleAt, distance, mean, midpoint } from './geometry'

describe('angleAt', () => {
  it('returns 90° for a right angle', () => {
    expect(angleAt({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(90)
  })

  it('returns 180° for aligned points and 0° for overlapping directions', () => {
    expect(angleAt({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(180)
    expect(angleAt({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 2, y: 0 })).toBeCloseTo(0)
  })

  it.each([30, 45, 60, 90, 120, 135, 150, 170])('measures %i° exactly', (deg) => {
    const rad = (deg * Math.PI) / 180
    const c = { x: Math.cos(rad), y: Math.sin(rad) }
    expect(angleAt({ x: 1, y: 0 }, { x: 0, y: 0 }, c)).toBeCloseTo(deg, 6)
  })

  it('is symmetric in its two outer points', () => {
    const a = { x: 0.2, y: 0.9 }
    const b = { x: 0.5, y: 0.5 }
    const c = { x: 0.9, y: 0.4 }
    expect(angleAt(a, b, c)).toBeCloseTo(angleAt(c, b, a))
  })

  it('corrects normalized coordinates with the aspect ratio', () => {
    // In a 2:1 frame, a normalized step of 0.5 on x equals a step of 1 on y.
    const aspect = 2
    const angle = angleAt({ x: 0.5, y: 0 }, { x: 0, y: 0 }, { x: 0.5, y: 1 }, aspect)
    expect(angle).toBeCloseTo(45)
    // Without the correction the same points would read ~63°.
    expect(angleAt({ x: 0.5, y: 0 }, { x: 0, y: 0 }, { x: 0.5, y: 1 })).toBeCloseTo(63.43, 1)
  })

  it('returns NaN when a segment has zero length', () => {
    expect(angleAt({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeNaN()
  })

  it('never returns NaN because of floating point rounding', () => {
    const a = { x: 0.1 + 0.2, y: 0.3 }
    expect(angleAt(a, { x: 0, y: 0 }, { x: 0.3, y: 0.3 })).toBeCloseTo(0, 5)
  })
})

describe('distance, midpoint and mean', () => {
  it('computes euclidean distances with the aspect ratio', () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBeCloseTo(5)
    expect(distance({ x: 0, y: 0 }, { x: 0.5, y: 0 }, 2)).toBeCloseTo(1)
  })

  it('computes midpoints', () => {
    expect(midpoint({ x: 0, y: 0 }, { x: 1, y: 2 })).toEqual({ x: 0.5, y: 1 })
  })

  it('computes means and returns NaN for an empty list', () => {
    expect(mean([1, 2, 3, 4])).toBe(2.5)
    expect(mean([])).toBeNaN()
  })
})
