import { describe, expect, it } from 'vitest'
import { ACTIVITY_IDS, HOLD_IDS } from './activities'
import { EXERCISES } from './exercises'
import { FIGURES, limbPath, project, type Figure, type Point } from './figures'
import { HOLDS } from './holds/definitions'
import { SIDES, type Landmark } from './landmarks'

/** The joints of a picture, as the pose model would report them on a square frame. */
function toLandmarks({ near, far }: Figure): Landmark[] {
  const landmarks: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0 }))
  const set = (index: number, [x, y]: Point) => {
    landmarks[index] = { x: x / 100, y: y / 100, z: 0, visibility: 1 }
  }
  for (const [side, limbs] of [[SIDES.left, near], [SIDES.right, far]] as const) {
    set(side.shoulder, limbs.arm.shoulder)
    set(side.elbow, limbs.arm.elbow)
    set(side.wrist, limbs.arm.wrist)
    set(side.hip, limbs.leg.hip)
    set(side.knee, limbs.leg.knee)
    set(side.ankle, limbs.leg.ankle)
  }
  return landmarks
}

const points = ({ head, near, far }: Figure): Point[] => [
  head,
  ...[near, far].flatMap(({ arm, leg }) => [arm.shoulder, arm.elbow, arm.wrist, leg.hip, leg.knee, leg.ankle, leg.toe]),
]

describe('figures', () => {
  it('has one picture per activity', () => {
    expect(Object.keys(FIGURES).toSorted()).toEqual([...ACTIVITY_IDS].toSorted())
  })

  it.each(ACTIVITY_IDS)('%s fits in the 100 × 100 frame', (id) => {
    for (const [x, y] of points(FIGURES[id])) {
      expect(x).toBeGreaterThan(2)
      expect(x).toBeLessThan(98)
      expect(y).toBeGreaterThan(2)
      expect(y).toBeLessThan(98)
    }
  })

  it.each(HOLD_IDS)('%s shows a position accepted by the strictest detection', (id) => {
    const result = HOLDS[id].evaluate(toLandmarks(FIGURES[id]), 1, 'strict')
    expect(result?.criteria.filter((c) => !c.ok)).toEqual([])
    expect(result?.inPosition).toBe(true)
  })

  it('the tuck picture is not mistaken for an advanced tuck', () => {
    expect(HOLDS.advtuckplanche.evaluate(toLandmarks(FIGURES.tuckplanche), 1, 'easy')?.inPosition).toBe(false)
  })

  it.each(ACTIVITY_IDS)('%s is drawn from the side the camera films', (id) => {
    const definition = { ...EXERCISES, ...HOLDS }[id]
    expect(FIGURES[id].view).toBe(definition.view)
  })
})

describe('project', () => {
  it('measures angles clockwise from the right, y pointing down', () => {
    const [x, y] = project([10, 10], 90, 5)
    expect(x).toBeCloseTo(10)
    expect(y).toBeCloseTo(15)
  })
})

describe('limbPath', () => {
  it('wraps the thicker end by more than half a turn, whichever it is', () => {
    expect(limbPath([0, 0], [10, 0], 3, 2)).toMatch(/A3 3 0 1 1 .*A2 2 0 0 1 /)
    expect(limbPath([0, 0], [10, 0], 2, 3)).toMatch(/A2 2 0 0 1 .*A3 3 0 1 1 /)
  })

  it('never produces NaN, even for a limb of no length', () => {
    expect(limbPath([5, 5], [5, 5], 3, 2)).not.toContain('NaN')
  })
})
