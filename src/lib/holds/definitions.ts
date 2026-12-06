/**
 * The five supported static holds.
 *
 * Image coordinates have y pointing DOWN: "above" means a smaller y.
 * Side-view holds use the side of the body that faces the camera.
 */
import type { FramingCheck } from '../exercises/types'
import { bestSide, isVisible, missingParts, SIDES, type Landmark, type SideIndices } from '../landmarks'
import { angleAt, distance, midpoint } from '../geometry'
import { isHorizontal, isStraight, isVertical, PLANCHE_STAGE, TOLERANCE as T, TOLERANCE_FACTOR } from './criteria'
import type { Criterion, CriterionKey, HoldCheck, HoldExercise, HoldId } from './types'

type Part = keyof SideIndices

/** Visible landmarks of the side facing the camera, or null if one is missing. */
function sidePoints(landmarks: readonly Landmark[], parts: readonly Part[]) {
  const side = SIDES[bestSide(landmarks, parts)]
  const points = {} as Record<Part, Landmark>
  for (const part of parts) {
    const lm = landmarks[side[part]]
    if (!isVisible(lm)) return null
    points[part] = lm
  }
  return points
}

function sideFraming(parts: readonly Part[]) {
  return (landmarks: readonly Landmark[]): FramingCheck => {
    const missing = missingParts(landmarks, bestSide(landmarks, parts), parts)
    return { ok: missing.length === 0, missing }
  }
}

/** Builds a HoldCheck from named booleans (order is kept for the UI). */
function check(entries: Array<[CriterionKey, boolean]>): HoldCheck {
  const criteria: Criterion[] = entries.map(([key, ok]) => ({ key, ok }))
  return { inPosition: criteria.every((c) => c.ok), criteria }
}

const ARM: Part[] = ['shoulder', 'elbow', 'wrist']
const BODY: Part[] = ['shoulder', 'elbow', 'wrist', 'hip', 'ankle']

/** L-sit: torso upright, straight legs held horizontally, straight arms pushing down. */
export const lsit: HoldExercise = {
  id: 'lsit',
  view: 'side',
  checkFraming: sideFraming([...ARM, 'hip', 'knee', 'ankle']),
  evaluate(landmarks, aspect, s) {
    const p = sidePoints(landmarks, [...ARM, 'hip', 'knee', 'ankle'])
    if (!p) return null
    return check([
      ['torsoUpright', isVertical(p.shoulder, p.hip, aspect, T.torsoUpright, s)],
      ['legsHorizontal', isHorizontal(p.hip, p.ankle, aspect, T.legsHorizontal, s)],
      ['legsStraight', isStraight(p.hip, p.knee, p.ankle, aspect, T.straightJoint, s)],
      ['armsStraight', isStraight(p.shoulder, p.elbow, p.wrist, aspect, T.straightArm, s)],
      ['handsBelow', p.wrist.y > p.shoulder.y],
    ])
  },
}

/** Front lever: hanging from a bar, straight body held horizontally, arms straight. */
export const frontlever: HoldExercise = {
  id: 'frontlever',
  view: 'side',
  checkFraming: sideFraming(BODY),
  evaluate(landmarks, aspect, s) {
    const p = sidePoints(landmarks, BODY)
    if (!p) return null
    return check([
      ['bodyHorizontal', isHorizontal(p.shoulder, p.ankle, aspect, T.horizontal, s)],
      ['bodyStraight', isStraight(p.shoulder, p.hip, p.ankle, aspect, T.straightJoint, s)],
      ['armsStraight', isStraight(p.shoulder, p.elbow, p.wrist, aspect, T.straightArm, s)],
      ['handsAbove', p.wrist.y < p.shoulder.y],
    ])
  },
}

/**
 * Planche: hands on the floor, straight body held horizontally in the air.
 * The "horizontal" check also rejects a push-up plank, whose body slopes
 * down to the feet on the floor (about 20-25°).
 */
export const planche: HoldExercise = {
  id: 'planche',
  view: 'side',
  checkFraming: sideFraming(BODY),
  evaluate(landmarks, aspect, s) {
    const p = sidePoints(landmarks, BODY)
    if (!p) return null
    return check([
      ['bodyHorizontal', isHorizontal(p.shoulder, p.ankle, aspect, T.horizontal, s)],
      ['bodyStraight', isStraight(p.shoulder, p.hip, p.ankle, aspect, T.straightJoint, s)],
      ['armsStraight', isStraight(p.shoulder, p.elbow, p.wrist, aspect, T.straightArm, s)],
      ['handsBelow', p.wrist.y > p.shoulder.y],
    ])
  },
}

const PLANCHE_PARTS: Part[] = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']

/**
 * Tuck stages of the planche progression: hands on the floor, straight
 * arms, back held horizontally and feet off the floor, knees bent.
 * - tuck: knees pulled to the chest (any hip angle is accepted, so a harder
 *   advanced tuck also counts);
 * - advanced tuck: flat back and hips opened, thighs at least about
 *   perpendicular to the back.
 */
function tuckPlanche(id: HoldId, advanced: boolean): HoldExercise {
  return {
    id,
    view: 'side',
    checkFraming: sideFraming(PLANCHE_PARTS),
    evaluate(landmarks, aspect, s) {
      const p = sidePoints(landmarks, PLANCHE_PARTS)
      if (!p) return null
      const armLength = distance(p.shoulder, p.elbow, aspect) + distance(p.elbow, p.wrist, aspect)
      const entries: Array<[CriterionKey, boolean]> = [
        ['torsoHorizontal', isHorizontal(p.shoulder, p.hip, aspect, advanced ? T.advTuckTorso : T.tuckTorso, s)],
      ]
      if (advanced) {
        const minHip = PLANCHE_STAGE.hipsOpenMin - PLANCHE_STAGE.hipsOpenMargin * TOLERANCE_FACTOR[s]
        entries.push(['hipsOpen', angleAt(p.shoulder, p.hip, p.knee, aspect) >= minHip])
      }
      entries.push(
        ['kneesBent', angleAt(p.hip, p.knee, p.ankle, aspect) <= PLANCHE_STAGE.kneesBentMax],
        ['feetUp', p.wrist.y - p.ankle.y >= PLANCHE_STAGE.feetUpRatio * armLength],
        ['armsStraight', isStraight(p.shoulder, p.elbow, p.wrist, aspect, T.straightArm, s)],
        ['handsBelow', p.wrist.y > p.shoulder.y],
      )
      return check(entries)
    },
  }
}

export const tuckplanche = tuckPlanche('tuckplanche', false)
export const advtuckplanche = tuckPlanche('advtuckplanche', true)

/** Handstand: upside down, straight vertical body, arms straight. */
export const handstand: HoldExercise = {
  id: 'handstand',
  view: 'side',
  checkFraming: sideFraming(BODY),
  evaluate(landmarks, aspect, s) {
    const p = sidePoints(landmarks, BODY)
    if (!p) return null
    return check([
      ['upsideDown', p.ankle.y < p.hip.y && p.hip.y < p.shoulder.y && p.shoulder.y < p.wrist.y],
      ['bodyVertical', isVertical(p.shoulder, p.ankle, aspect, T.vertical, s)],
      ['bodyStraight', isStraight(p.shoulder, p.hip, p.ankle, aspect, T.straightJoint, s)],
      ['armsStraight', isStraight(p.shoulder, p.elbow, p.wrist, aspect, T.straightArm, s)],
    ])
  },
}

/**
 * Human flag, filmed from the front: the body sticks out horizontally from a
 * vertical pole, one arm above pulling and one below pushing.
 */
export const humanflag: HoldExercise = {
  id: 'humanflag',
  view: 'front',
  checkFraming(landmarks) {
    const parts: Part[] = ['shoulder', 'elbow', 'wrist', 'hip', 'ankle']
    const missing = parts.filter(
      (part) => !isVisible(landmarks[SIDES.left[part]]) || !isVisible(landmarks[SIDES.right[part]]),
    )
    return { ok: missing.length === 0, missing }
  },
  evaluate(landmarks, aspect, s) {
    const get = (part: Part) => [landmarks[SIDES.left[part]], landmarks[SIDES.right[part]]] as const
    const all = (['shoulder', 'elbow', 'wrist', 'hip', 'ankle'] as const).flatMap((part) => get(part))
    if (!all.every((lm) => isVisible(lm))) return null
    const [ls, rs] = get('shoulder')
    const [le, re] = get('elbow')
    const [lw, rw] = get('wrist')
    const [lh, rh] = get('hip')
    const [la, ra] = get('ankle')
    const shoulders = midpoint(ls, rs)
    const hips = midpoint(lh, rh)
    const ankles = midpoint(la, ra)
    const topWrist = lw.y < rw.y ? lw : rw
    const bottomWrist = lw.y < rw.y ? rw : lw
    const armsStraight =
      isStraight(ls, le, lw, aspect, T.straightArm, s) && isStraight(rs, re, rw, aspect, T.straightArm, s)
    return check([
      ['bodyHorizontal', isHorizontal(shoulders, ankles, aspect, T.horizontal, s)],
      ['bodyStraight', isStraight(shoulders, hips, ankles, aspect, T.straightJoint, s)],
      ['armsStraight', armsStraight],
      // One hand above the shoulders, the other below, stacked on the pole.
      [
        'armsStacked',
        topWrist.y < shoulders.y &&
          bottomWrist.y > shoulders.y &&
          isVertical(topWrist, bottomWrist, aspect, T.torsoUpright, s),
      ],
    ])
  },
}

export const HOLDS: Record<HoldId, HoldExercise> = {
  lsit,
  frontlever,
  handstand,
  humanflag,
  tuckplanche,
  advtuckplanche,
  planche,
}

/** Display order: the planche progression stays together, easiest stage first. */
export const HOLD_IDS: readonly HoldId[] = [
  'lsit',
  'handstand',
  'frontlever',
  'humanflag',
  'tuckplanche',
  'advtuckplanche',
  'planche',
]

export function isHoldId(value: unknown): value is HoldId {
  // Object.hasOwn, not `in`: inherited names like "toString" are not holds.
  return typeof value === 'string' && Object.hasOwn(HOLDS, value)
}
