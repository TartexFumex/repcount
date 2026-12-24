/**
 * Poses of the illustrated athlete, one per activity.
 *
 * A pose is described by joint angles on a body with fixed proportions, not
 * by hand-drawn paths: every figure keeps the same build, and the tests can
 * feed the joints to the real hold detection to prove that the picture shows
 * a position the app accepts.
 *
 * Units are those of a 100 × 100 picture, y pointing DOWN. Angles are in
 * degrees: 0 = right, 90 = down, 180 = left, -90 = up.
 */
import type { ActivityId } from './activities'

export type Point = readonly [x: number, y: number]

/** Segment lengths, at scale 1. */
export const BODY = { neck: 11.5, torso: 25, thigh: 20, shin: 19, foot: 5, upperArm: 14, forearm: 14 } as const

export interface Arm {
  shoulder: Point
  elbow: Point
  wrist: Point
}

export interface Leg {
  hip: Point
  knee: Point
  ankle: Point
  toe: Point
}

/** Scenery drawn around the athlete. */
export type Prop =
  | { kind: 'floor'; y: number }
  | { kind: 'bar'; from: Point; to: Point }
  | { kind: 'pole'; x: number }
  | { kind: 'parallettes'; at: Point; floor: number }
  | { kind: 'wall'; x: number }
  /** Bench or step, standing on the floor. */
  | { kind: 'box'; x: number; y: number; w: number }
  /** Low bar seen from its end. */
  | { kind: 'post'; x: number; y: number }
  /** Parallel bars, `y` being the height of the bars. */
  | { kind: 'rack'; x: number; w: number; y: number; floor?: number }

export interface Figure {
  view: 'side' | 'front'
  /** Thickness factor, equal to the scale of the body. */
  scale: number
  head: Point
  /** Unit vector from the back of the head to the face; null seen from the front. */
  face: Point | null
  /** Limbs nearest to the viewer (the athlete's left side in front views). */
  near: { arm: Arm; leg: Leg }
  far: { arm: Arm; leg: Leg }
  props: Prop[]
}

/** The point `length` away from `from` in the direction `angle`. */
export function project(from: Point, angle: number, length: number): Point {
  const rad = (angle * Math.PI) / 180
  return [from[0] + Math.cos(rad) * length, from[1] + Math.sin(rad) * length]
}

type ArmAngles = readonly [upperArm: number, forearm: number]
type LegAngles = readonly [thigh: number, shin: number, foot: number]

function arm(shoulder: Point, [upper, fore]: ArmAngles, scale: number): Arm {
  const elbow = project(shoulder, upper, BODY.upperArm * scale)
  return { shoulder, elbow, wrist: project(elbow, fore, BODY.forearm * scale) }
}

function leg(hip: Point, [thigh, shin, foot]: LegAngles, scale: number): Leg {
  const knee = project(hip, thigh, BODY.thigh * scale)
  const ankle = project(knee, shin, BODY.shin * scale)
  return { hip, knee, ankle, toe: project(ankle, foot, BODY.foot * scale) }
}

interface SidePose {
  shoulder: Point
  scale?: number
  /** Direction from the shoulders to the hips. */
  torso: number
  /** Direction from the shoulders to the head. */
  head: number
  /** Direction the athlete looks in. */
  gaze: number
  arm: ArmAngles
  leg: LegAngles
  /** Limbs of the far side, when they differ from the near side. */
  farArm?: ArmAngles
  farLeg?: LegAngles
  /** Shift of the far side, which gives the figure some depth. */
  depth?: Point
  props: Prop[]
}

function side(p: SidePose): Figure {
  const scale = p.scale ?? 1
  const [dx, dy] = p.depth ?? [2, -1.5]
  const hip = project(p.shoulder, p.torso, BODY.torso * scale)
  const behind = ([x, y]: Point): Point => [x + dx, y + dy]
  return {
    view: 'side',
    scale,
    head: project(p.shoulder, p.head, BODY.neck * scale),
    face: project([0, 0], p.gaze, 1),
    near: { arm: arm(p.shoulder, p.arm, scale), leg: leg(hip, p.leg, scale) },
    far: {
      arm: arm(behind(p.shoulder), p.farArm ?? p.arm, scale),
      leg: leg(behind(hip), p.farLeg ?? p.leg, scale),
    },
    props: p.props,
  }
}

interface FrontPose {
  /** Middle of the shoulders. */
  chest: Point
  scale?: number
  /** Direction from the shoulders to the hips. */
  torso: number
  arms: readonly [near: ArmAngles, far: ArmAngles]
  legs: readonly [near: LegAngles, far: LegAngles]
  props: Prop[]
}

export const HALF_SHOULDERS = 8
export const HALF_HIPS = 4.2

function front(p: FrontPose): Figure {
  const scale = p.scale ?? 1
  const pelvis = project(p.chest, p.torso, BODY.torso * scale)
  // The athlete's near side is the one 90° counter-clockwise from the torso on screen.
  const across = (centre: Point, half: number) => project(centre, p.torso - 90, half * scale)
  return {
    view: 'front',
    scale,
    head: project(p.chest, p.torso + 180, BODY.neck * scale),
    face: null,
    near: {
      arm: arm(across(p.chest, HALF_SHOULDERS), p.arms[0], scale),
      leg: leg(across(pelvis, HALF_HIPS), p.legs[0], scale),
    },
    far: {
      arm: arm(across(p.chest, -HALF_SHOULDERS), p.arms[1], scale),
      leg: leg(across(pelvis, -HALF_HIPS), p.legs[1], scale),
    },
    props: p.props,
  }
}

export const FIGURES: Record<ActivityId, Figure> = {
  // ---- Counted exercises -------------------------------------------------------
  pushup: side({
    shoulder: [24, 43],
    torso: 19,
    head: 196,
    gaze: 115,
    arm: [88, 88],
    leg: [19, 19, 80],
    props: [{ kind: 'floor', y: 73.5 }],
  }),
  situp: side({
    shoulder: [32, 47],
    torso: 57,
    head: -62,
    gaze: 20,
    arm: [40, -65],
    leg: [-42, 62, 5],
    props: [{ kind: 'floor', y: 74 }],
  }),
  pullup: front({
    chest: [50, 31],
    scale: 0.92,
    torso: 90,
    arms: [
      [40, -68],
      [140, -112],
    ],
    legs: [
      [86, 95, 90],
      [94, 85, 90],
    ],
    props: [{ kind: 'bar', from: [8, 27], to: [92, 27] }],
  }),
  jumpingjack: front({
    chest: [50, 33],
    scale: 0.95,
    torso: 90,
    arms: [
      [-35, -62],
      [-145, -118],
    ],
    legs: [
      [62, 68, 40],
      [118, 112, 140],
    ],
    props: [{ kind: 'floor', y: 95 }],
  }),

  // ---- Timed holds -------------------------------------------------------------
  lsit: side({
    shoulder: [31, 32],
    torso: 88,
    head: -86,
    gaze: 0,
    arm: [92, 88],
    leg: [-2, -2, -25],
    props: [{ kind: 'parallettes', at: [31, 61], floor: 78 }],
  }),
  handstand: side({
    shoulder: [49, 67],
    scale: 0.88,
    torso: -90,
    head: 112,
    gaze: 180,
    arm: [90, 90],
    leg: [-90, -90, -90],
    depth: [2.5, 0],
    props: [{ kind: 'floor', y: 94 }],
  }),
  frontlever: side({
    shoulder: [25, 63],
    torso: 0,
    head: 180,
    gaze: -90,
    arm: [-66, -66],
    farArm: [-56, -56],
    leg: [0, 0, -5],
    props: [{ kind: 'bar', from: [16, 46.5], to: [70, 24] }],
  }),
  humanflag: front({
    chest: [36, 50],
    scale: 0.86,
    torso: 0,
    arms: [
      [-142, -142],
      [142, 142],
    ],
    legs: [
      [1, 1, 0],
      [-1, -1, 0],
    ],
    props: [{ kind: 'pole', x: 16 }],
  }),
  tuckplanche: side({
    shoulder: [41, 45],
    torso: -8,
    head: 195,
    gaze: 120,
    arm: [76, 76],
    leg: [142, 6, 10],
    props: [{ kind: 'floor', y: 75 }],
  }),
  advtuckplanche: side({
    shoulder: [29, 45],
    torso: 0,
    head: 195,
    gaze: 120,
    arm: [72, 72],
    leg: [75, -8, 0],
    props: [{ kind: 'floor', y: 74.5 }],
  }),
  planche: side({
    shoulder: [24, 47],
    torso: -1,
    head: 195,
    gaze: 120,
    arm: [68, 68],
    leg: [-1, -1, 0],
    props: [{ kind: 'floor', y: 76 }],
  }),
}

/**
 * Outline of a limb: two circles of different radii and their common
 * tangents, so that thighs and forearms taper instead of being plain lines.
 */
export function limbPath(a: Point, b: Point, ra: number, rb: number): string {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const direction = Math.atan2(b[1] - a[1], b[0] - a[0])
  // Clamped: when a circle contains the other one there is no tangent.
  const spread = Math.acos(Math.max(-1, Math.min(1, (ra - rb) / (length || 1))))
  const on = ([x, y]: Point, r: number, angle: number) =>
    `${(x + r * Math.cos(angle)).toFixed(2)} ${(y + r * Math.sin(angle)).toFixed(2)}`
  // The thicker end is wrapped by more than half a turn, the thinner one by less.
  const [turnA, turnB] = ra >= rb ? [1, 0] : [0, 1]
  return [
    `M${on(a, ra, direction + spread)}`,
    `A${ra} ${ra} 0 ${turnA} 1 ${on(a, ra, direction - spread)}`,
    `L${on(b, rb, direction - spread)}`,
    `A${rb} ${rb} 0 ${turnB} 1 ${on(b, rb, direction + spread)}`,
    'Z',
  ].join('')
}
