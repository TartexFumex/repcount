/**
 * MediaPipe Pose landmark indices and visibility helpers.
 *
 * The Pose Landmarker returns 33 landmarks per detected person. Only the ones
 * needed to count repetitions are named here. See
 * https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker
 */
import type { Point } from './geometry'

/** One landmark as returned by MediaPipe (normalized coordinates). */
export interface Landmark extends Point {
  /** Depth relative to the hips; smaller = closer to the camera. */
  z: number
  /** Probability (0 to 1) that the landmark is visible in the image. */
  visibility: number
}

/** Indices of the landmarks used by RepCount. */
export const LM = {
  nose: 0,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
} as const

/** Body parts shown to the user when they are not detected. */
export type BodyPart = 'nose' | 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle'

/** Body side as seen by the model ("left" is the person's left). */
export type Side = 'left' | 'right'

/** Landmark indices of one side of the body. */
export interface SideIndices {
  shoulder: number
  elbow: number
  wrist: number
  hip: number
  knee: number
  ankle: number
}

export const SIDES: Record<Side, SideIndices> = {
  left: {
    shoulder: LM.leftShoulder,
    elbow: LM.leftElbow,
    wrist: LM.leftWrist,
    hip: LM.leftHip,
    knee: LM.leftKnee,
    ankle: LM.leftAnkle,
  },
  right: {
    shoulder: LM.rightShoulder,
    elbow: LM.rightElbow,
    wrist: LM.rightWrist,
    hip: LM.rightHip,
    knee: LM.rightKnee,
    ankle: LM.rightAnkle,
  },
}

/** Minimum visibility score for a landmark to be trusted. */
export const MIN_VISIBILITY = 0.5

/** Small tolerance: a landmark slightly outside the frame is still usable. */
const FRAME_MARGIN = 0.05

/** True if the landmark is confidently detected and inside the frame. */
export function isVisible(lm: Landmark | undefined, minVisibility = MIN_VISIBILITY): lm is Landmark {
  if (!lm) return false
  return (
    lm.visibility >= minVisibility &&
    lm.x >= -FRAME_MARGIN &&
    lm.x <= 1 + FRAME_MARGIN &&
    lm.y >= -FRAME_MARGIN &&
    lm.y <= 1 + FRAME_MARGIN
  )
}

/** Average visibility of a set of landmarks (0 if one is missing). */
export function averageVisibility(landmarks: readonly Landmark[], indices: readonly number[]): number {
  if (indices.length === 0) return 0
  let sum = 0
  for (const i of indices) {
    const lm = landmarks[i]
    if (!lm) return 0
    sum += lm.visibility
  }
  return sum / indices.length
}

/**
 * Picks the body side facing the camera, i.e. the one whose given parts are
 * the most visible. Used for exercises filmed from the side.
 */
export function bestSide(landmarks: readonly Landmark[], parts: readonly (keyof SideIndices)[]): Side {
  const score = (side: Side) => averageVisibility(landmarks, parts.map((p) => SIDES[side][p]))
  return score('left') >= score('right') ? 'left' : 'right'
}

/** Lists the body parts among `parts` that are not visible on `side`. */
export function missingParts(
  landmarks: readonly Landmark[],
  side: Side,
  parts: readonly (keyof SideIndices)[],
): BodyPart[] {
  return parts.filter((p) => !isVisible(landmarks[SIDES[side][p]]))
}

/**
 * Pairs of landmark indices to draw the skeleton overlay (upper body, arms
 * and legs; the face and hands are skipped to keep the drawing readable).
 */
export const SKELETON_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [LM.leftShoulder, LM.rightShoulder],
  [LM.leftShoulder, LM.leftElbow],
  [LM.leftElbow, LM.leftWrist],
  [LM.rightShoulder, LM.rightElbow],
  [LM.rightElbow, LM.rightWrist],
  [LM.leftShoulder, LM.leftHip],
  [LM.rightShoulder, LM.rightHip],
  [LM.leftHip, LM.rightHip],
  [LM.leftHip, LM.leftKnee],
  [LM.leftKnee, LM.leftAnkle],
  [LM.rightHip, LM.rightKnee],
  [LM.rightKnee, LM.rightAnkle],
]
