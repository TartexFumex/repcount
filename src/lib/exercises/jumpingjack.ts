/**
 * Jumping jacks, filmed from the front.
 *
 * Main signal: 180° minus the arm elevation. The arm elevation is the angle
 * at the shoulder between the torso (shoulder -> hip) and the arm
 * (shoulder -> wrist): ~15° arms down, ~160° arms above the head. Using
 * "180 - elevation" keeps the RepCounter convention (high at rest, low at
 * the peak of the movement). The UI shows the elevation itself (toDisplay).
 *
 * Peak condition: the feet must be apart when the arms are up, measured as
 * the distance between the ankles divided by the distance between the hips
 * (independent of the distance to the camera).
 */
import { angleAt, distance, mean } from '../geometry'
import { isVisible, LM, SIDES, type BodyPart, type Landmark, type Side } from '../landmarks'
import type { Exercise, Strictness } from './types'

/** Minimum arm elevation (degrees) at the top, per strictness. */
export const JACK_ARMS_UP: Record<Strictness, number> = { easy: 110, normal: 125, strict: 140 }

/** Minimum ankle spread (in hip widths) at the top, per strictness. */
export const JACK_FEET_APART: Record<Strictness, number> = { easy: 1.3, normal: 1.6, strict: 1.9 }

/** Arm elevation of one side, or null if not visible. */
function armElevation(landmarks: readonly Landmark[], side: Side, aspect: number): number | null {
  const hip = landmarks[SIDES[side].hip]
  const shoulder = landmarks[SIDES[side].shoulder]
  const wrist = landmarks[SIDES[side].wrist]
  if (!isVisible(hip) || !isVisible(shoulder) || !isVisible(wrist)) return null
  return angleAt(hip, shoulder, wrist, aspect)
}

/** Ankle spread in hip widths, or null when the legs are not visible. */
export function feetSpread(landmarks: readonly Landmark[], aspect: number): number | null {
  const la = landmarks[LM.leftAnkle]
  const ra = landmarks[LM.rightAnkle]
  const lh = landmarks[LM.leftHip]
  const rh = landmarks[LM.rightHip]
  if (!isVisible(la) || !isVisible(ra) || !isVisible(lh) || !isVisible(rh)) return null
  const hips = distance(lh, rh, aspect)
  if (hips === 0) return null
  return distance(la, ra, aspect) / hips
}

export const jumpingjack: Exercise = {
  id: 'jumpingjack',
  view: 'front',
  signalLabel: 'shoulder',
  toDisplay: (value) => 180 - value,

  thresholds: (strictness) => ({
    restAbove: 140, // arms back down: elevation below 40°
    peakBelow: 180 - JACK_ARMS_UP[strictness],
    attemptMargin: 15,
    // Jumping jacks are fast (about one per second).
    minRepMs: 300,
  }),

  checkFraming(landmarks) {
    const missing: BodyPart[] = []
    for (const part of ['shoulder', 'wrist', 'hip', 'ankle'] as const) {
      const ok = isVisible(landmarks[SIDES.left[part]]) && isVisible(landmarks[SIDES.right[part]])
      if (!ok) missing.push(part)
    }
    return { ok: missing.length === 0, missing }
  },

  measure(landmarks, aspect, strictness) {
    const elevations = (['left', 'right'] as const)
      .map((side) => armElevation(landmarks, side, aspect))
      .filter((a): a is number => a !== null)
    if (elevations.length === 0) return null
    const value = 180 - mean(elevations)
    const spread = feetSpread(landmarks, aspect)
    // Without visible feet we cannot check the legs: do not block counting.
    const peakOk = spread === null || spread >= JACK_FEET_APART[strictness]
    return { value, peakOk, formOk: true, formValue: spread ?? undefined }
  },
}
