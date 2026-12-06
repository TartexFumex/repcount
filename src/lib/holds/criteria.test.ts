import { describe, expect, it } from 'vitest'
import { inclination, isHorizontal, isStraight, isVertical, TOLERANCE_FACTOR } from './criteria'

describe('inclination', () => {
  it.each([
    [{ x: 0, y: 0 }, { x: 1, y: 0 }, 0],
    [{ x: 0, y: 0 }, { x: 0, y: 1 }, 90],
    [{ x: 0, y: 0 }, { x: 1, y: 1 }, 45],
    [{ x: 1, y: 1 }, { x: 0, y: 0 }, 45],
    [{ x: 0, y: 0 }, { x: -1, y: 0 }, 0],
  ])('%o -> %o is %d°', (a, b, expected) => {
    expect(inclination(a, b)).toBeCloseTo(expected, 6)
  })

  it('corrects normalized coordinates with the aspect ratio', () => {
    // 0.5 normalized width on a 2:1 frame is as long as 1 normalized height.
    expect(inclination({ x: 0, y: 0 }, { x: 0.5, y: 1 }, 2)).toBeCloseTo(45, 6)
  })

  it('is NaN for a zero-length segment', () => {
    expect(inclination({ x: 0.3, y: 0.3 }, { x: 0.3, y: 0.3 })).toBeNaN()
  })
})

describe('tolerances', () => {
  it('strictness scales tolerances monotonically', () => {
    expect(TOLERANCE_FACTOR.easy).toBeGreaterThan(TOLERANCE_FACTOR.normal)
    expect(TOLERANCE_FACTOR.normal).toBeGreaterThan(TOLERANCE_FACTOR.strict)
  })

  const tilted = (deg: number) => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) })
  const o = { x: 0, y: 0 }

  it.each([
    [10, 'strict', true],
    [12, 'strict', false],
    [14, 'normal', true],
    [16, 'normal', false],
    [20, 'easy', true],
    [22, 'easy', false],
  ] as const)('a segment tilted by %d° is horizontal in %s mode: %s', (deg, s, expected) => {
    expect(isHorizontal(o, tilted(deg), 1, 15, s)).toBe(expected)
  })

  it.each([
    [80, 'normal', true],
    [70, 'normal', false],
    [70, 'easy', true],
  ] as const)('a segment at %d° is vertical in %s mode: %s', (deg, s, expected) => {
    expect(isVertical(o, tilted(deg), 1, 15, s)).toBe(expected)
  })

  it('a zero-length segment is neither horizontal nor vertical', () => {
    expect(isHorizontal(o, o, 1, 15, 'easy')).toBe(false)
    expect(isVertical(o, o, 1, 15, 'easy')).toBe(false)
  })

  it('checks straight joints', () => {
    const a = { x: 0, y: 0 }
    const b = { x: 1, y: 0 }
    expect(isStraight(a, b, { x: 2, y: 0 }, 1, 25, 'strict')).toBe(true)
    expect(isStraight(a, b, { x: 2, y: 1 }, 1, 25, 'normal')).toBe(false) // 135°
    expect(isStraight(a, b, { x: 2, y: 0.3 }, 1, 25, 'normal')).toBe(true) // ~163°
  })
})
