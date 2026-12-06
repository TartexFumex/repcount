import { describe, expect, it } from 'vitest'
import { pushupPose } from '../test/poses'
import { averageVisibility, bestSide, isVisible, LM, missingParts, SIDES, SKELETON_CONNECTIONS } from './landmarks'

const lm = (x: number, y: number, visibility: number) => ({ x, y, z: 0, visibility })

describe('isVisible', () => {
  it('requires a visibility score of at least 0.5', () => {
    expect(isVisible(lm(0.5, 0.5, 0.5))).toBe(true)
    expect(isVisible(lm(0.5, 0.5, 0.49))).toBe(false)
  })

  it('accepts points slightly outside the frame, rejects far ones', () => {
    expect(isVisible(lm(-0.04, 1.04, 1))).toBe(true)
    expect(isVisible(lm(-0.2, 0.5, 1))).toBe(false)
    expect(isVisible(lm(0.5, 1.3, 1))).toBe(false)
  })

  it('handles missing landmarks and custom thresholds', () => {
    expect(isVisible(undefined)).toBe(false)
    expect(isVisible(lm(0.5, 0.5, 0.3), 0.2)).toBe(true)
  })
})

describe('side selection', () => {
  it('picks the side facing the camera', () => {
    expect(bestSide(pushupPose(170, 175, { side: 'left' }), ['shoulder', 'elbow'])).toBe('left')
    expect(bestSide(pushupPose(170, 175, { side: 'right' }), ['shoulder', 'elbow'])).toBe('right')
  })

  it('computes the average visibility, 0 when a landmark is missing', () => {
    const pose = pushupPose(170)
    expect(averageVisibility(pose, [LM.leftShoulder, LM.leftElbow])).toBeCloseTo(0.95)
    expect(averageVisibility(pose, [99])).toBe(0)
    expect(averageVisibility(pose, [])).toBe(0)
  })

  it('lists the missing body parts', () => {
    const pose = pushupPose(170, 175, { hide: [LM.leftAnkle, LM.leftWrist] })
    expect(missingParts(pose, 'left', ['shoulder', 'wrist', 'ankle'])).toEqual(['wrist', 'ankle'])
  })
})

describe('skeleton definition', () => {
  it('only references valid landmark indices', () => {
    for (const [a, b] of SKELETON_CONNECTIONS) {
      expect(a).toBeGreaterThanOrEqual(0)
      expect(b).toBeLessThan(33)
    }
  })

  it('defines symmetric left and right sides', () => {
    for (const part of Object.keys(SIDES.left) as (keyof typeof SIDES.left)[]) {
      expect(SIDES.right[part] - SIDES.left[part]).toBe(1)
    }
  })
})
