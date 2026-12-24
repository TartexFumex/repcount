/**
 * Animated demonstrations of the exercise library.
 *
 * A move is a loop of key frames. Hands and feet that rest on something are
 * given as a target point and the elbow or knee is solved from it (two-bone
 * inverse kinematics), so they stay planted while the body moves. Free limbs
 * are given as angles. The result is a Figure, drawn by the same component as
 * the still pictures of lib/figures; units and angles are the same too.
 *
 * Being drawn from numbers, the whole set weighs a few kilobytes, works
 * offline and carries no third-party video rights.
 */
import { BODY, HALF_HIPS, HALF_SHOULDERS, project, type Arm, type Figure, type Leg, type Point, type Prop } from './figures'
import { LIBRARY, type LibraryId } from './library'

/** Two angles, or a hand target with the side the elbow bends to. */
type ArmSpec = readonly [upperArm: number, forearm: number] | readonly [x: number, y: number, bend: number]
/** Three angles, or an ankle target with the side the knee bends to and the foot angle. */
type LegSpec =
  | readonly [thigh: number, shin: number, foot: number]
  | readonly [x: number, y: number, bend: number, foot: number]

interface KeyFrame {
  hips: Point
  /** Direction from the hips to the shoulders. */
  torso: number
  arm: ArmSpec
  leg: LegSpec
  /** Far limbs, when they differ from the near ones. */
  farArm?: ArmSpec
  farLeg?: LegSpec
  /** Direction from the shoulders to the head, that of the torso by default. */
  head?: number
  gaze?: number
  scale?: number
  /** Seen from the front instead of from the side. */
  front?: boolean
}

interface Move {
  props: Prop[]
  /** The first frame is complete, the next ones only give what changes from it. */
  frames: readonly [KeyFrame, ...Partial<KeyFrame>[]]
}

/** Straight body from the shoulder to the ankle: where the hips are and how the torso leans. */
function plank(sx: number, sy: number, ax: number, ay: number, scale = 0.92): { hips: Point; torso: number } {
  const angle = (Math.atan2(sy - ay, sx - ax) * 180) / Math.PI
  return { hips: project([sx, sy], angle + 180, BODY.torso * scale), torso: angle < 0 ? angle + 360 : angle }
}

const floor = (y: number): Prop => ({ kind: 'floor', y })
/** Floor under a standing athlete. */
const F = floor(91.5)
const bar: Prop = { kind: 'bar', from: [8, 11], to: [92, 11] }

// Starting positions shared by several moves.
const stand: KeyFrame = { hips: [50, 49.3], torso: -90, arm: [88, 82], leg: [50, 88, -1, 0] }
const push: Pick<KeyFrame, 'scale' | 'gaze' | 'head' | 'arm' | 'leg'> = { scale: 0.92, gaze: 115, head: 196, arm: [26, 76, -1], leg: [80, 73, 1, 80] }
const lying: KeyFrame = { hips: [48, 83], torso: 180, gaze: -90, head: 180, arm: [4, 0], leg: [70, 84, -1, 0] }
const four: KeyFrame = { hips: [40, 65], torso: -6, head: -8, gaze: 60, arm: [66, 86, 1], leg: [90, 178, 172] }
const hang: KeyFrame = { front: true, scale: 0.82, hips: [50, 53.9], torso: -90, arm: [66, 12.5, -1], farArm: [34, 12.5, 1], leg: [88, 92, 90], farLeg: [92, 88, 90] }

const MOVES: Record<LibraryId, Move> = {
  pushup: { props: [floor(79)], frames: [{ ...push, ...plank(26, 50.5, 80, 73) }, { ...plank(22, 67, 80, 73) }] },
  kneepushup: { props: [floor(79)], frames: [{ ...push, arm: [30, 76, -1], ...plank(30, 51, 65, 74), leg: [33, -28, -60] }, { ...plank(25, 66, 65, 74), leg: [12, -28, -60] }] },
  inclinepushup: { props: [F, { kind: 'box', x: 14, y: 62, w: 26 }], frames: [{ ...push, arm: [30, 59, -1], ...plank(33, 34, 76, 85), leg: [70, 85, 1, 60] }, { ...plank(24, 49, 70, 85) }] },
  declinepushup: { props: [F, { kind: 'box', x: 68, y: 64, w: 26 }], frames: [{ ...push, arm: [23, 88.5, -1], head: 185, ...plank(23, 63, 80, 58), leg: [80, 58, 1, 70] }, { ...plank(22, 79, 80, 58) }] },
  pikepushup: { props: [F], frames: [{ scale: 0.92, hips: [50, 44], torso: 128, head: 120, gaze: 60, arm: [22, 88, -1], leg: [74, 85, 1, 75] }, { hips: [46, 47], torso: 122, head: 130 }] },
  shouldertap: { props: [floor(79)], frames: [{ ...push, arm: [26, 76, 1], ...plank(26, 50.5, 80, 73), farArm: [28, 75, -1] }, { arm: [30, 54, 1] }] },
  benchdip: { props: [F, { kind: 'box', x: 10, y: 69, w: 24 }], frames: [{ hips: [40, 64], torso: -98, gaze: 0, arm: [33, 66.5, 1], leg: [70, 88, -1, -20] }, { hips: [43, 80], torso: -98 }] },
  dip: { props: [F, { kind: 'rack', x: 24, w: 52, y: 52 }], frames: [{ scale: 0.86, hips: [50, 47.5], torso: -90, gaze: 0, arm: [50, 50, 1], leg: [75, 150, 160] }, { hips: [46, 58], torso: -72 }] },
  pullup: { props: [bar], frames: [hang, { hips: [50, 41] }] },
  negpullup: { props: [bar], frames: [{ ...hang, hips: [50, 41] }, { hips: [50, 53.5] }] },
  row: { props: [F, { kind: 'post', x: 37, y: 38 }], frames: [{ scale: 0.92, gaze: -80, head: 196, arm: [37, 38, -1], ...plank(29, 63, 84, 84), leg: [84, 84, 1, -80] }, { ...plank(36, 50.5, 84, 84) }] },
  superman: { props: [floor(89)], frames: [{ scale: 0.92, hips: [54, 83], torso: 180, head: 184, gaze: 150, arm: [180, 180], leg: [0, 0, 5] }, { torso: 194, head: 200, arm: [196, 200], leg: [-13, -16, -10] }] },
  hang: { props: [bar], frames: [hang] },
  squat: { props: [F], frames: [stand, { hips: [36, 70], torso: -60, arm: [4, -4] }] },
  jumpsquat: { props: [F], frames: [{ ...stand, scale: 0.9, hips: [38, 71], torso: -58, arm: [100, 60] }, { hips: [50, 53], torso: -90, arm: [110, 100] }, { hips: [50, 42], torso: -90, arm: [120, 110], leg: [50, 77, -1, 65] }, { hips: [50, 53], torso: -88 }] },
  wallsit: { props: [F, { kind: 'wall', x: 26 }], frames: [{ hips: [33, 68.5], torso: -90, arm: [84, 30], leg: [53, 88, -1, 0] }] },
  reverselunge: { props: [F], frames: [{ ...stand, hips: [62, 49.3], leg: [62, 88, -1, 0], farLeg: [60, 87, -1, 0] }, { hips: [47, 66], leg: [62, 88, -1, 0], farLeg: [21, 84, -1, 60], arm: [80, 20] }] },
  jumplunge: { props: [F], frames: [{ ...stand, scale: 0.9, hips: [48, 68], leg: [64, 88, -1, 0], farLeg: [26, 85, -1, 60], arm: [120, 60], farArm: [70, -20] }, { hips: [48, 44], leg: [52, 76, -1, 50], farLeg: [44, 76, -1, 60] }, { leg: [26, 85, -1, 60], farLeg: [64, 88, -1, 0], arm: [70, -20], farArm: [120, 60] }, { hips: [48, 44], leg: [44, 76, -1, 60], farLeg: [52, 76, -1, 50] }] },
  splitsquat: { props: [F, { kind: 'box', x: 4, y: 71, w: 22 }], frames: [{ ...stand, hips: [47, 50], leg: [54, 88, -1, 0], farLeg: [20, 67, -1, 120] }, { hips: [42, 67], torso: -78, arm: [80, 20] }] },
  stepup: { props: [F, { kind: 'box', x: 52, y: 73, w: 34 }], frames: [{ ...stand, scale: 0.8, hips: [40, 58], torso: -80, leg: [62, 70, -1, 0], farLeg: [38, 88, -1, 0] }, { hips: [62, 40], torso: -90, farLeg: [64, 69, -1, 0] }] },
  calfraise: { props: [F], frames: [stand, { hips: [52, 44.5], leg: [52, 83.5, -1, 55] }] },
  bridge: { props: [floor(88)], frames: [lying, { hips: [47, 68], torso: 146, head: 172, arm: [6, 0] }] },
  legbridge: { props: [floor(88)], frames: [{ ...lying, farLeg: [-30, -30, -60] }, { hips: [47, 68], torso: 146, head: 172, arm: [6, 0], farLeg: [-34, -34, -60] }] },
  donkeykick: { props: [floor(89)], frames: [{ ...four, farLeg: [90, 178, 172] }, { leg: [188, 262, 180] }] },
  deadlift1: { props: [F], frames: [{ ...stand, farLeg: [92, 92, 10] }, { hips: [46, 51], torso: -4, gaze: 60, arm: [90, 90], farLeg: [183, 183, 95] }] },
  situp: { props: [floor(88)], frames: [{ ...lying, hips: [46, 82], arm: [-70, 180], leg: [68, 84, -1, 0] }, { torso: 290, head: 295, gaze: 0, arm: [25, -75] }] },
  crunch: { props: [floor(88)], frames: [{ ...lying, arm: [-70, 180] }, { torso: 206, head: 220, gaze: -50, arm: [-50, 200] }] },
  legraise: { props: [floor(88)], frames: [{ ...lying, leg: [-6, -6, -50] }, { leg: [-86, -86, -130] }] },
  bicycle: { props: [floor(88)], frames: [{ ...lying, torso: 204, head: 215, gaze: -50, arm: [-50, 200], leg: [-115, 10, 0], farLeg: [-15, -15, -50] }, { leg: [-15, -15, -50], farLeg: [-115, 10, 0] }] },
  hollow: { props: [floor(88)], frames: [{ ...lying, scale: 0.88, hips: [52, 82], torso: 194, head: 200, arm: [204, 204], leg: [-16, -16, -20] }] },
  plank: { props: [floor(79)], frames: [{ ...push, arm: [90, 180], ...plank(26, 63, 84, 73), leg: [84, 73, 1, 80] }] },
  sideplank: { props: [floor(84)], frames: [{ front: true, scale: 0.9, hips: [48, 66], torso: 196, arm: [-90, -90], farArm: [92, 20], leg: [16, 16, -60], farLeg: [18, 18, -50] }] },
  deadbug: { props: [floor(88)], frames: [{ ...lying, scale: 0.9, hips: [52, 83], arm: [-90, -90], farArm: [-90, -90], leg: [-90, 0, -70], farLeg: [-90, 0, -70] }, { arm: [-172, -172], farLeg: [-10, -10, -60] }, { arm: [-90, -90], farLeg: [-90, 0, -70] }, { farArm: [-172, -172], leg: [-10, -10, -60] }] },
  birddog: { props: [floor(89)], frames: [{ ...four, scale: 0.86, hips: [44, 68], arm: [66, 86, 1], farArm: [67, 86, 1] }, { farArm: [-8, -8], leg: [184, 184, 100] }] },
  kneeraise: { props: [bar], frames: [{ scale: 0.86, hips: [50, 57], torso: -90, gaze: 0, arm: [50, 11.5, 1], leg: [90, 92, 60] }, { hips: [48, 57], torso: -84, leg: [-12, 85, 40] }] },
  jumpingjack: { props: [F], frames: [{ front: true, scale: 0.88, hips: [50, 55], torso: -90, arm: [78, 84], farArm: [102, 96], leg: [54, 88, -1, 60], farLeg: [46, 88, 1, 120] }, { hips: [50, 57], arm: [-48, -66], farArm: [228, 246], leg: [68, 88, -1, 50], farLeg: [32, 88, 1, 130] }] },
  burpee: { props: [F], frames: [{ scale: 0.82, hips: [50, 56], torso: -90, gaze: 0, arm: [88, 84], leg: [50, 88, -1, 0] }, { hips: [38, 74], torso: -38, gaze: 60, arm: [64, 88, 1], leg: [48, 87, -1, 20] }, { ...plank(66, 66, 18, 85, 0.82), torso: -21, head: -10, gaze: 60, arm: [64, 88, 1], leg: [18, 85, -1, 80] }, { hips: [38, 74], torso: -38, gaze: 60, arm: [64, 88, 1], leg: [48, 87, -1, 20] }, { hips: [50, 51], arm: [-80, -86], leg: [50, 82, -1, 65] }] },
  highknees: { props: [F], frames: [{ ...stand, leg: [-8, 92, 30], farLeg: [50, 88, -1, 0], arm: [120, 40], farArm: [60, -30] }, { leg: [50, 88, -1, 0], farLeg: [-8, 92, 30], arm: [60, -30], farArm: [120, 40] }] },
  buttkicks: { props: [F], frames: [{ ...stand, leg: [84, 215, 120], farLeg: [90, 90, 0], arm: [110, 30], farArm: [70, -20] }, { leg: [90, 90, 0], farLeg: [84, 215, 120], arm: [70, -20], farArm: [110, 30] }] },
  climber: { props: [floor(79)], frames: [{ ...push, ...plank(26, 50.5, 80, 73), leg: [48, 71, 1, 80], farLeg: [80, 73, 1, 80] }, { leg: [80, 73, 1, 80], farLeg: [48, 71, 1, 80] }] },
  lsit: { props: [floor(80), { kind: 'rack', x: 21, w: 20, y: 63, floor: 80 }], frames: [{ hips: [32, 58], torso: -92, gaze: 0, arm: [31, 61, 1], leg: [-2, -2, -25] }] },
  handstand: { props: [floor(94)], frames: [{ scale: 0.86, hips: [50, 45], torso: 90, head: 112, gaze: 180, arm: [90, 90], leg: [-90, -90, -90] }] },
  tuckplanche: { props: [floor(75)], frames: [{ hips: [66, 41.5], torso: 172, head: 195, gaze: 120, arm: [76, 76], leg: [142, 6, 10] }] },
  advtuckplanche: { props: [floor(74.5)], frames: [{ hips: [54, 45], torso: 180, head: 195, gaze: 120, arm: [72, 72], leg: [75, -8, 0] }] },
  planche: { props: [floor(76)], frames: [{ hips: [49, 46.6], torso: 179, head: 195, gaze: 120, arm: [68, 68], leg: [-1, -1, 0] }] },
  frontlever: { props: [{ kind: 'bar', from: [16, 46.5], to: [70, 24] }], frames: [{ hips: [50, 63], torso: 180, head: 180, gaze: -90, arm: [-66, -66], farArm: [-56, -56], leg: [0, 0, -5] }] },
  humanflag: { props: [{ kind: 'pole', x: 16 }], frames: [{ front: true, scale: 0.86, hips: [57.5, 50], torso: 180, arm: [-142, -142], farArm: [142, 142], leg: [1, 1, 0], farLeg: [-1, -1, 0] }] },
  cobra: { props: [floor(88)], frames: [{ hips: [48, 81], torso: -48, head: -75, gaze: -20, arm: [68, 86, 1], leg: [178, 178, 178] }] },
  childpose: { props: [floor(88)], frames: [{ hips: [34, 73], torso: 14, head: 22, gaze: 90, arm: [18, 4], leg: [32, 176, 176] }] },
  downdog: { props: [F], frames: [{ scale: 0.92, hips: [48, 48], torso: 40, head: 52, gaze: 130, arm: [44, 44], leg: [22, 87, -1, 10] }] },
  forwardfold: { props: [F], frames: [{ hips: [44, 50], torso: 72, head: 84, gaze: 180, arm: [57, 87, 1], leg: [50, 88, -1, 0] }] },
  hipflexor: { props: [F], frames: [{ hips: [48, 66], torso: -92, gaze: 0, arm: [70, 40], leg: [68, 88, -1, 0], farLeg: [118, 178, 178] }] },
  quadstretch: { props: [F], frames: [{ ...stand, arm: [38, 57, 1], leg: [92, 238, 200], farLeg: [50, 88, -1, 0], farArm: [20, 0] }] },
  seatedfold: { props: [floor(88)], frames: [{ hips: [26, 82], torso: -32, head: -14, gaze: 40, arm: [40, 18], leg: [2, 2, -80] }] },
}

type Side = 'near' | 'far'

/** Middle joint and end of a two-segment limb. */
function solve(from: Point, spec: ArmSpec | LegSpec, isAngles: boolean, upper: number, lower: number): [Point, Point] {
  if (isAngles) {
    const middle = project(from, spec[0], upper)
    return [middle, project(middle, spec[1], lower)]
  }
  const dx = spec[0] - from[0]
  const dy = spec[1] - from[1]
  // A target out of reach straightens the limb towards it.
  const distance = Math.max(0.01, Math.min(Math.hypot(dx, dy), (upper + lower) * 0.999))
  const direction = (Math.atan2(dy, dx) * 180) / Math.PI
  const cosine = (upper ** 2 + distance ** 2 - lower ** 2) / (2 * upper * distance)
  const opening = (Math.acos(Math.max(-1, Math.min(1, cosine))) * 180) / Math.PI
  return [project(from, direction + (spec[2] as number) * opening, upper), project(from, direction, distance)]
}

/** Computes every joint of a frame. */
function toFigure(frame: KeyFrame, props: Prop[]): Figure {
  const scale = frame.scale ?? 1
  const chest = project(frame.hips, frame.torso, BODY.torso * scale)
  // Front view: both sides are spread around the spine. Side view: the far side is slightly shifted.
  const joint = (centre: Point, half: number, side: Side): Point => {
    if (frame.front) return project(centre, frame.torso + 90, half * scale * (side === 'near' ? 1 : -1))
    return side === 'near' ? centre : [centre[0] + 2, centre[1] - 1.5]
  }
  const arm = (side: Side, spec: ArmSpec): Arm => {
    const shoulder = joint(chest, HALF_SHOULDERS, side)
    const [elbow, wrist] = solve(shoulder, spec, spec.length === 2, BODY.upperArm * scale, BODY.forearm * scale)
    return { shoulder, elbow, wrist }
  }
  const leg = (side: Side, spec: LegSpec): Leg => {
    const hip = joint(frame.hips, HALF_HIPS, side)
    const [knee, ankle] = solve(hip, spec, spec.length === 3, BODY.thigh * scale, BODY.shin * scale)
    return { hip, knee, ankle, toe: project(ankle, spec.at(-1)!, BODY.foot * scale) }
  }
  return {
    view: frame.front ? 'front' : 'side',
    scale,
    head: project(chest, frame.head ?? frame.torso, BODY.neck * scale),
    face: frame.front ? null : project([0, 0], frame.gaze ?? 0, 1),
    near: { arm: arm('near', frame.arm), leg: leg('near', frame.leg) },
    far: { arm: arm('far', frame.farArm ?? frame.arm), leg: leg('far', frame.farLeg ?? frame.leg) },
    props,
  }
}

const angleOf = (a: Point, b: Point) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
const mix = (a: number, b: number, ratio: number) => a + (b - a) * ratio

/** Blends two limbs. When one is a target and the other angles, both are turned into angles. */
function mixLimb<T extends ArmSpec | LegSpec>(a: T, b: T, ratio: number, anglesOf: (which: 'a' | 'b') => number[]): T {
  if (a.length === b.length) return a.map((v, i) => mix(v, b[i]!, ratio)) as unknown as T
  const from = anglesOf('a')
  // Shortest way round, so that a limb never makes a full turn.
  const to = anglesOf('b').map((v, i) => v - 360 * Math.round((v - from[i]!) / 360))
  return from.map((v, i) => mix(v, to[i]!, ratio)) as unknown as T
}

function mixFrames(a: KeyFrame, b: KeyFrame, ratio: number): KeyFrame {
  const armAngles = (side: Side) => (which: 'a' | 'b') => {
    const { shoulder, elbow, wrist } = toFigure(which === 'a' ? a : b, [])[side].arm
    return [angleOf(shoulder, elbow), angleOf(elbow, wrist)]
  }
  const legAngles = (side: Side) => (which: 'a' | 'b') => {
    const { hip, knee, ankle, toe } = toFigure(which === 'a' ? a : b, [])[side].leg
    return [angleOf(hip, knee), angleOf(knee, ankle), angleOf(ankle, toe)]
  }
  return {
    front: a.front,
    scale: a.scale,
    hips: [mix(a.hips[0], b.hips[0], ratio), mix(a.hips[1], b.hips[1], ratio)],
    torso: mix(a.torso, b.torso, ratio),
    head: mix(a.head ?? a.torso, b.head ?? b.torso, ratio),
    gaze: mix(a.gaze ?? 0, b.gaze ?? 0, ratio),
    arm: mixLimb(a.arm, b.arm, ratio, armAngles('near')),
    farArm: mixLimb(a.farArm ?? a.arm, b.farArm ?? b.arm, ratio, armAngles('far')),
    leg: mixLimb(a.leg, b.leg, ratio, legAngles('near')),
    farLeg: mixLimb(a.farLeg ?? a.leg, b.farLeg ?? b.leg, ratio, legAngles('far')),
  }
}

/** Milliseconds from one key frame to the next. */
function frameDuration(id: LibraryId): number {
  const { tempo } = LIBRARY[id]
  if (tempo) return tempo === 'fast' ? 330 : 1700
  return MOVES[id].frames.length > 2 ? 480 : 950
}

/** True for exercises that are held still: their picture never changes. */
export function isStill(id: LibraryId): boolean {
  return MOVES[id].frames.length === 1
}

/** Duration of one loop of the animation, in milliseconds. */
export function loopDuration(id: LibraryId): number {
  return MOVES[id].frames.length * frameDuration(id)
}

/** The athlete `ms` milliseconds after the start of the animation. */
export function moveFigure(id: LibraryId, ms: number): Figure {
  const { props, frames } = MOVES[id]
  const at = (i: number): KeyFrame => ({ ...frames[0], ...frames[i % frames.length] })
  if (isStill(id)) return toFigure(at(0), props)
  const position = Math.max(0, ms) / frameDuration(id)
  const index = Math.floor(position)
  // Ease in and out, with a short stop on each key frame.
  const ratio = (1 - Math.cos(Math.min(1, (position - index) * 1.15) * Math.PI)) / 2
  return toFigure(mixFrames(at(index), at(index + 1), ratio), props)
}

/** Most telling still picture of an exercise: its second key frame. */
export function stillFigure(id: LibraryId): Figure {
  return moveFigure(id, isStill(id) ? 0 : frameDuration(id))
}
