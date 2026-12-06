/**
 * Synthetic pose generators for tests.
 *
 * They build the 33 MediaPipe landmarks of a person in a known position
 * (e.g. a push-up with the elbow at exactly 95°), so the exercise logic can
 * be tested precisely without any camera or neural network.
 *
 * Coordinates are built in a square space then divided by the aspect ratio
 * on x, exactly like a real normalized frame of width/height = `aspect`.
 */
import type { Point } from '../lib/geometry'
import { LM, SIDES, type Landmark, type Side } from '../lib/landmarks'

const DEG = Math.PI / 180

/** Rotates a vector by `deg` degrees. */
function rotate(v: Point, deg: number): Point {
  const c = Math.cos(deg * DEG)
  const s = Math.sin(deg * DEG)
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c }
}

const add = (a: Point, b: Point, k = 1): Point => ({ x: a.x + b.x * k, y: a.y + b.y * k })

/** 33 landmarks far outside the frame with zero visibility. */
function emptyPose(): Landmark[] {
  return Array.from({ length: 33 }, () => ({ x: -1, y: -1, z: 0, visibility: 0 }))
}

/** Converts square-space points into normalized landmarks. */
function put(pose: Landmark[], index: number, p: Point, aspect: number, visibility: number) {
  pose[index] = { x: p.x / aspect, y: p.y, z: 0, visibility }
}

export interface PoseOptions {
  /** Frame width / height. */
  aspect?: number
  /** Side of the body facing the camera. */
  side?: Side
  /** Visibility of the side facing the camera. */
  visibility?: number
  /** Landmarks to hide (visibility 0). */
  hide?: number[]
}

/** Copies the visible side onto the hidden side with a low visibility. */
function addHiddenSide(pose: Landmark[], side: Side) {
  const other: Side = side === 'left' ? 'right' : 'left'
  for (const part of Object.keys(SIDES[side]) as (keyof (typeof SIDES)['left'])[]) {
    const src = pose[SIDES[side][part]]
    pose[SIDES[other][part]] = { ...src, x: src.x + 0.01, visibility: 0.2 }
  }
}

function hide(pose: Landmark[], indices: number[] = []) {
  for (const i of indices) pose[i] = { ...pose[i], visibility: 0 }
}

/**
 * Side view of a push-up.
 * @param elbowAngle shoulder-elbow-wrist angle in degrees (180 = arms straight)
 * @param bodyLine shoulder-hip-ankle angle in degrees (180 = straight body)
 */
export function pushupPose(elbowAngle: number, bodyLine = 175, opts: PoseOptions = {}): Landmark[] {
  const { aspect = 16 / 9, side = 'left', visibility = 0.95 } = opts
  const s = SIDES[side]
  const pose = emptyPose()
  // The forearm stays vertical (hand on the floor); the upper arm rotates
  // around the elbow so that the angle at the elbow equals elbowAngle.
  const wrist = { x: 0.5, y: 0.8 }
  const elbow = add(wrist, { x: 0, y: -1 }, 0.17)
  const realShoulder = add(elbow, rotate({ x: 0, y: 1 }, elbowAngle), 0.17)
  const hip = add(realShoulder, { x: 1, y: 0 }, 0.35)
  const ankle = add(hip, { x: -Math.cos(bodyLine * DEG), y: Math.sin(bodyLine * DEG) }, 0.45)
  const knee = { x: (hip.x + ankle.x) / 2, y: (hip.y + ankle.y) / 2 }
  put(pose, s.shoulder, realShoulder, aspect, visibility)
  put(pose, s.elbow, elbow, aspect, visibility)
  put(pose, s.wrist, wrist, aspect, visibility)
  put(pose, s.hip, hip, aspect, visibility)
  put(pose, s.knee, knee, aspect, visibility)
  put(pose, s.ankle, ankle, aspect, visibility)
  put(pose, LM.nose, add(realShoulder, { x: -0.06, y: -0.02 }), aspect, visibility)
  addHiddenSide(pose, side)
  hide(pose, opts.hide)
  return pose
}

/**
 * Side view of a sit-up.
 * @param hipAngle shoulder-hip-knee angle in degrees (~140 lying, ~55 sitting)
 */
export function situpPose(hipAngle: number, opts: PoseOptions = {}): Landmark[] {
  const { aspect = 16 / 9, side = 'left', visibility = 0.95 } = opts
  const s = SIDES[side]
  const pose = emptyPose()
  const hip = { x: 0.45, y: 0.75 }
  const thigh = { x: Math.cos(45 * DEG), y: -Math.sin(45 * DEG) } // knees up at 45°
  const knee = add(hip, thigh, 0.2)
  const ankle = add(knee, { x: 0.6, y: 0.8 }, 0.2)
  const torso = rotate(thigh, -hipAngle) // rotate towards the head side
  const shoulder = add(hip, torso, 0.3)
  put(pose, s.hip, hip, aspect, visibility)
  put(pose, s.knee, knee, aspect, visibility)
  put(pose, s.ankle, ankle, aspect, visibility)
  put(pose, s.shoulder, shoulder, aspect, visibility)
  put(pose, s.elbow, add(shoulder, torso, 0.08), aspect, visibility)
  put(pose, s.wrist, add(shoulder, torso, 0.12), aspect, visibility)
  put(pose, LM.nose, add(shoulder, torso, 0.1), aspect, visibility)
  addHiddenSide(pose, side)
  hide(pose, opts.hide)
  return pose
}

/**
 * Front view of a pull-up. Hands are fixed on the bar (y = 0.2).
 * @param elbowAngle elbow angle of both arms (180 = hanging)
 * @param headOffset distance from the shoulders line up to the nose
 */
export function pullupPose(elbowAngle: number, opts: PoseOptions & { headOffset?: number } = {}): Landmark[] {
  const { aspect = 16 / 9, visibility = 0.95, headOffset = 0.1 } = opts
  const pose = emptyPose()
  const L = 0.13
  const build = (side: Side, wristX: number, inward: number) => {
    const wrist = { x: wristX, y: 0.2 }
    const elbow = add(wrist, { x: 0, y: 1 }, L) // forearm hangs straight down
    const dir = rotate({ x: 0, y: -1 }, inward * elbowAngle) // elbow -> shoulder
    const shoulder = add(elbow, dir, L)
    put(pose, SIDES[side].wrist, wrist, aspect, visibility)
    put(pose, SIDES[side].elbow, elbow, aspect, visibility)
    put(pose, SIDES[side].shoulder, shoulder, aspect, visibility)
    put(pose, SIDES[side].hip, add(shoulder, { x: 0, y: 1 }, 0.3), aspect, visibility)
    return shoulder
  }
  // The person faces the camera: their left arm is on the right of the image.
  const left = build('left', 0.7, -1)
  const right = build('right', 0.3, 1)
  const middle = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 }
  put(pose, LM.nose, add(middle, { x: 0, y: -1 }, headOffset), aspect, visibility)
  hide(pose, opts.hide)
  return pose
}

/** Deterministic pseudo-random generator (Park-Miller), for reproducible noise. */
export function seededRandom(seed: number): () => number {
  let state = seed % 2147483647
  if (state <= 0) state += 2147483646
  return () => {
    state = (state * 16807) % 2147483647
    return (state - 1) / 2147483646
  }
}

/** Adds Gaussian-like jitter to every landmark (simulates detection noise). */
export function jitter(pose: Landmark[], amount: number, random: () => number): Landmark[] {
  const noise = () => (random() + random() + random() - 1.5) * amount
  return pose.map((lm) => ({ ...lm, x: lm.x + noise(), y: lm.y + noise() }))
}

/**
 * Samples a smooth movement between `high` and `low` (cosine profile),
 * `reps` times, at `fps` frames per second. Returns [timeMs, value] pairs.
 */
export function cycle(
  reps: number,
  { high, low, periodMs = 2000, fps = 30, lows }: { high: number; low: number; periodMs?: number; fps?: number; lows?: number[] },
): Array<[number, number]> {
  const frames: Array<[number, number]> = []
  const dt = 1000 / fps
  const total = reps * periodMs
  for (let t = 0; t <= total + periodMs / 2; t += dt) {
    const i = Math.min(reps - 1, Math.floor(t / periodMs))
    const bottom = lows?.[i] ?? low
    const phase = t >= total ? 0 : (t % periodMs) / periodMs
    const value = bottom + (high - bottom) * (0.5 + 0.5 * Math.cos(phase * 2 * Math.PI))
    frames.push([t, value])
  }
  return frames
}

/**
 * Front view of a jumping jack.
 * @param armElevation angle between torso and arms (15 = arms down, 160 = up)
 * @param feetSpread ankle distance in hip widths (1 = feet together under the hips)
 */
export function jumpingJackPose(armElevation: number, feetSpread = 1, opts: PoseOptions = {}): Landmark[] {
  const { aspect = 9 / 16, visibility = 0.95 } = opts
  const pose = emptyPose()
  const hipHalf = 0.05
  // Centre of the body in square space (the frame is `aspect` wide).
  const cx = aspect / 2
  const build = (side: Side, dirX: number) => {
    const shoulder = { x: cx + dirX * 0.07, y: 0.35 }
    const hip = { x: cx + dirX * hipHalf, y: 0.6 }
    // The arm starts along the torso (shoulder -> hip) and rotates outwards
    // by armElevation degrees.
    const torsoLength = Math.hypot(hip.x - shoulder.x, hip.y - shoulder.y)
    const torso = { x: (hip.x - shoulder.x) / torsoLength, y: (hip.y - shoulder.y) / torsoLength }
    const arm = rotate(torso, -dirX * armElevation)
    const elbow = add(shoulder, arm, 0.12)
    const wrist = add(shoulder, arm, 0.24)
    const ankle = { x: cx + dirX * hipHalf * feetSpread, y: 0.92 }
    const knee = { x: (hip.x + ankle.x) / 2, y: (hip.y + ankle.y) / 2 }
    const s = SIDES[side]
    put(pose, s.shoulder, shoulder, aspect, visibility)
    put(pose, s.elbow, elbow, aspect, visibility)
    put(pose, s.wrist, wrist, aspect, visibility)
    put(pose, s.hip, hip, aspect, visibility)
    put(pose, s.knee, knee, aspect, visibility)
    put(pose, s.ankle, ankle, aspect, visibility)
  }
  // Facing the camera: the person's left side is on the right of the image.
  build('left', 1)
  build('right', -1)
  put(pose, LM.nose, { x: cx, y: 0.27 }, aspect, visibility)
  hide(pose, opts.hide)
  return pose
}

// ---------------------------------------------------------------------------
// Street workout holds
// ---------------------------------------------------------------------------

/** Unit vector at `deg` degrees in image space (0 = right, 90 = DOWN). */
const dir = (deg: number): Point => ({ x: Math.cos(deg * DEG), y: Math.sin(deg * DEG) })

type HoldPart = 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle'

/** Places one side of the body and mirrors it, faintly, on the other side. */
function sidePose(points: Record<HoldPart, Point>, opts: PoseOptions, defaultAspect = 16 / 9): Landmark[] {
  const { aspect = defaultAspect, side = 'left', visibility = 0.95 } = opts
  const pose = emptyPose()
  const s = SIDES[side]
  for (const part of Object.keys(points) as HoldPart[]) put(pose, s[part], points[part], aspect, visibility)
  put(pose, LM.nose, add(points.shoulder, { x: 0, y: -0.06 }), aspect, visibility)
  addHiddenSide(pose, side)
  hide(pose, opts.hide)
  return pose
}

export interface LsitOptions extends PoseOptions {
  /** Torso tilt away from vertical, degrees. */
  torsoTilt?: number
  /** Legs below the horizontal, degrees (positive = feet lower). */
  legDrop?: number
  /** Knee bend, degrees (0 = straight legs). */
  kneeBend?: number
  /** Elbow bend, degrees (0 = straight arms). */
  elbowBend?: number
}

/** Side view of an L-sit (default: perfect form). */
export function lsitPose(o: LsitOptions = {}): Landmark[] {
  const { torsoTilt = 0, legDrop = 0, kneeBend = 0, elbowBend = 0 } = o
  const shoulder = { x: 0.6, y: 0.35 }
  const hip = add(shoulder, dir(90 + torsoTilt), 0.25)
  const knee = add(hip, dir(legDrop), 0.2)
  const ankle = add(knee, dir(legDrop + kneeBend), 0.2)
  const elbow = add(shoulder, dir(95), 0.13)
  const wrist = add(elbow, dir(95 + elbowBend), 0.13)
  return sidePose({ shoulder, elbow, wrist, hip, knee, ankle }, o)
}

export interface LeverOptions extends PoseOptions {
  /** Body tilt from the horizontal, degrees (positive = feet lower). */
  bodyTilt?: number
  /** Hip bend (pike), degrees. */
  hipBend?: number
  /** Elbow bend, degrees. */
  elbowBend?: number
  /** 'above': hanging from a bar (front lever); 'below': hands on the floor (planche). */
  hands?: 'above' | 'below'
}

/** Side view of a horizontal body: front lever (hands above) or planche (hands below). */
export function leverPose(o: LeverOptions = {}): Landmark[] {
  const { bodyTilt = 0, hipBend = 0, elbowBend = 0, hands = 'above' } = o
  const shoulder = { x: 0.45, y: 0.5 }
  const hip = add(shoulder, dir(bodyTilt), 0.3)
  const knee = add(hip, dir(bodyTilt + hipBend), 0.22)
  const ankle = add(knee, dir(bodyTilt + hipBend), 0.22)
  const armDir = hands === 'above' ? -80 : 80
  const elbow = add(shoulder, dir(armDir), 0.13)
  const wrist = add(elbow, dir(armDir + (hands === 'above' ? -elbowBend : elbowBend)), 0.13)
  return sidePose({ shoulder, elbow, wrist, hip, knee, ankle }, o)
}

export interface HandstandOptions extends PoseOptions {
  /** Body tilt from vertical, degrees. */
  bodyTilt?: number
  /** Hip bend, degrees. */
  hipBend?: number
  /** Elbow bend, degrees. */
  elbowBend?: number
  /** Feet down instead of up (standing with arms down). */
  upright?: boolean
}

/** Side view of a handstand (default: perfect form). */
export function handstandPose(o: HandstandOptions = {}): Landmark[] {
  const { bodyTilt = 0, hipBend = 0, elbowBend = 0, upright = false } = o
  const flip = upright ? -1 : 1
  const wrist = { x: 0.9, y: upright ? 0.15 : 0.9 }
  const up = -90 * flip
  const elbow = add(wrist, dir(up), 0.12)
  const shoulder = add(elbow, dir(up - elbowBend), 0.12)
  const hip = add(shoulder, dir(up + bodyTilt), 0.25)
  const knee = add(hip, dir(up + bodyTilt + hipBend), 0.2)
  const ankle = add(knee, dir(up + bodyTilt + hipBend), 0.2)
  return sidePose({ shoulder, elbow, wrist, hip, knee, ankle }, o)
}

export interface FlagOptions extends PoseOptions {
  /** Body tilt from the horizontal, degrees (positive = feet lower). */
  bodyTilt?: number
  /** Hip bend, degrees. */
  hipBend?: number
  /** false: both hands above the shoulders (hanging), not a flag grip. */
  stacked?: boolean
}

/** Front view of a human flag on a vertical pole on the left of the frame. */
export function humanFlagPose(o: FlagOptions = {}): Landmark[] {
  const { aspect = 16 / 9, visibility = 0.95, bodyTilt = 0, hipBend = 0, stacked = true } = o
  const pose = emptyPose()
  const body = dir(bodyTilt)
  const legs = dir(bodyTilt + hipBend)
  // Shoulders are stacked vertically (the body is sideways to the camera's
  // horizontal); the right side is the top one.
  const shoulders = { left: { x: 0.45, y: 0.5 }, right: { x: 0.45, y: 0.4 } }
  const wrists = stacked
    ? { right: { x: 0.3, y: 0.25 }, left: { x: 0.3, y: 0.65 } }
    : { right: { x: 0.3, y: 0.25 }, left: { x: 0.32, y: 0.3 } }
  for (const side of ['left', 'right'] as const) {
    const s = SIDES[side]
    const shoulder = shoulders[side]
    const wrist = wrists[side]
    const elbow = { x: (shoulder.x + wrist.x) / 2, y: (shoulder.y + wrist.y) / 2 }
    const hip = add(shoulder, body, 0.3)
    const knee = add(hip, legs, 0.22)
    const ankle = add(knee, legs, 0.22)
    put(pose, s.shoulder, shoulder, aspect, visibility)
    put(pose, s.elbow, elbow, aspect, visibility)
    put(pose, s.wrist, wrist, aspect, visibility)
    put(pose, s.hip, hip, aspect, visibility)
    put(pose, s.knee, knee, aspect, visibility)
    put(pose, s.ankle, ankle, aspect, visibility)
  }
  put(pose, LM.nose, { x: 0.38, y: 0.45 }, aspect, visibility)
  hide(pose, o.hide)
  return pose
}

export interface PlancheStageOptions extends PoseOptions {
  /** Hip angle shoulder-hip-knee, degrees (45 = tuck, 90 = advanced tuck, 180 = straight). */
  hipAngle?: number
  /** Knee angle hip-knee-ankle, degrees (180 = straight legs). */
  kneeAngle?: number
  /** Back tilt from the horizontal, degrees (negative = hips higher than shoulders). */
  torsoTilt?: number
  /** Elbow bend, degrees. */
  elbowBend?: number
  /** Puts the feet on the floor (a crouch, not a planche). */
  feetDown?: boolean
}

/**
 * Side view of a planche stage. Default: a clean tuck planche. Hands are on
 * the floor at the left; the body points to the right.
 */
export function plancheStagePose(o: PlancheStageOptions = {}): Landmark[] {
  const { hipAngle = 45, kneeAngle = 45, torsoTilt = -10, elbowBend = 0, feetDown = false } = o
  const shoulder = { x: 0.45, y: 0.45 }
  const elbow = add(shoulder, dir(80), 0.15)
  const wrist = add(elbow, dir(80 + elbowBend), 0.15)
  const hip = add(shoulder, dir(torsoTilt), 0.28)
  // Thigh: rotated from the hip -> shoulder direction by the hip angle, downwards.
  const thighDir = 180 + torsoTilt - hipAngle
  const knee = add(hip, dir(thighDir), 0.2)
  // Shin: rotated from the knee -> hip direction by the knee angle, backwards.
  const ankle = feetDown ? { x: knee.x + 0.1, y: wrist.y } : add(knee, dir(thighDir + 180 + kneeAngle), 0.2)
  return sidePose({ shoulder, elbow, wrist, hip, knee, ankle }, o)
}
