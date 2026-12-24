import { describe, expect, it } from 'vitest'
import { BODY, type Figure, type Point } from './figures'
import { LIBRARY_IDS } from './library'
import { isStill, loopDuration, moveFigure, stillFigure } from './moves'

const joints = ({ head, near, far }: Figure): Point[] => [
  head,
  ...[near, far].flatMap(({ arm, leg }) => [arm.shoulder, arm.elbow, arm.wrist, leg.hip, leg.knee, leg.ankle, leg.toe]),
]
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Instants spread over a whole loop. */
const instants = (id: (typeof LIBRARY_IDS)[number]) => Array.from({ length: 40 }, (_, i) => (loopDuration(id) * i) / 40)

describe('moves', () => {
  it.each(LIBRARY_IDS)('%s stays in the picture during the whole loop', (id) => {
    for (const ms of instants(id)) {
      for (const [x, y] of joints(moveFigure(id, ms))) {
        expect(x).toBeGreaterThan(0)
        expect(x).toBeLessThan(100)
        expect(y).toBeGreaterThan(0)
        expect(y).toBeLessThan(96)
      }
    }
  })

  it.each(LIBRARY_IDS)('%s never stretches a limb', (id) => {
    for (const ms of instants(id)) {
      const figure = moveFigure(id, ms)
      for (const { arm, leg } of [figure.near, figure.far]) {
        expect(distance(arm.shoulder, arm.elbow)).toBeCloseTo(BODY.upperArm * figure.scale, 3)
        expect(distance(arm.elbow, arm.wrist)).toBeCloseTo(BODY.forearm * figure.scale, 0)
        expect(distance(leg.hip, leg.knee)).toBeCloseTo(BODY.thigh * figure.scale, 3)
        expect(distance(leg.knee, leg.ankle)).toBeCloseTo(BODY.shin * figure.scale, 0)
      }
    }
  })

  it.each(LIBRARY_IDS.filter((id) => !isStill(id)))('%s moves smoothly and loops without a jump', (id) => {
    const step = 20
    let moved = 0
    for (let ms = 0; ms < loopDuration(id); ms += step) {
      const before = joints(moveFigure(id, ms))
      const after = joints(moveFigure(id, ms + step))
      const largest = Math.max(...before.map((p, i) => distance(p, after[i])))
      expect(largest).toBeLessThan(9)
      moved = Math.max(moved, largest)
    }
    expect(moved).toBeGreaterThan(0.05)
  })

  it('keeps hands and feet planted during a push-up', () => {
    const start = moveFigure('pushup', 0)
    for (const ms of instants('pushup')) {
      const { near } = moveFigure('pushup', ms)
      expect(distance(near.arm.wrist, start.near.arm.wrist)).toBeLessThan(1)
      expect(distance(near.leg.ankle, start.near.leg.ankle)).toBeLessThan(1)
    }
  })

  it('does not move the exercises that are held still', () => {
    expect(isStill('plank')).toBe(true)
    expect(moveFigure('plank', 700)).toEqual(moveFigure('plank', 0))
    expect(stillFigure('plank')).toEqual(moveFigure('plank', 0))
  })

  it('shows the hard part of the movement in still pictures', () => {
    expect(stillFigure('squat').near.leg.hip[1]).toBeGreaterThan(moveFigure('squat', 0).near.leg.hip[1] + 10)
  })
})
