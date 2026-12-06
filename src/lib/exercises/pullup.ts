/**
 * Pull-ups, filmed from the front.
 *
 * Signal: elbow angle averaged over both arms (one arm is enough if the other
 * is hidden), ~170° hanging and below ~120° at the top.
 * Peak condition: the nose must rise to the height of the hands (the bar).
 * The tolerance is expressed in shoulder widths so it does not depend on the
 * distance to the camera.
 */
import { angleAt, distance, mean } from '../geometry'
import { isVisible, LM, SIDES, type BodyPart, type Landmark, type Side } from '../landmarks'
import type { Exercise, Strictness } from './types'

/**
 * How far below the hands the nose may stay at the top, in shoulder widths.
 * Negative = the nose must go *above* the hands.
 */
export const PULLUP_NOSE_TOLERANCE: Record<Strictness, number> = { easy: 0.4, normal: 0.1, strict: -0.15 }

/** Elbow angle of one arm, or null if the arm is not visible. */
function armAngle(landmarks: readonly Landmark[], side: Side, aspect: number): number | null {
  const s = landmarks[SIDES[side].shoulder]
  const e = landmarks[SIDES[side].elbow]
  const w = landmarks[SIDES[side].wrist]
  if (!isVisible(s) || !isVisible(e) || !isVisible(w)) return null
  return angleAt(s, e, w, aspect)
}

export const pullup: Exercise = {
  id: 'pullup',
  view: 'front',
  signalLabel: 'elbow',

  thresholds: () => ({
    restAbove: 150,
    peakBelow: 120,
    attemptMargin: 15,
    minRepMs: 600,
  }),

  checkFraming(landmarks) {
    const missing: BodyPart[] = []
    if (!isVisible(landmarks[LM.nose])) missing.push('nose')
    for (const part of ['shoulder', 'elbow', 'wrist'] as const) {
      // For a front view both arms should be visible.
      const ok = isVisible(landmarks[SIDES.left[part]]) && isVisible(landmarks[SIDES.right[part]])
      if (!ok) missing.push(part)
    }
    return { ok: missing.length === 0, missing }
  },

  measure(landmarks, aspect, strictness) {
    const angles = (['left', 'right'] as const)
      .map((side) => armAngle(landmarks, side, aspect))
      .filter((a): a is number => a !== null)
    const nose = landmarks[LM.nose]
    if (angles.length === 0 || !isVisible(nose)) return null

    const value = mean(angles)
    const lw = landmarks[LM.leftWrist]
    const rw = landmarks[LM.rightWrist]
    const ls = landmarks[LM.leftShoulder]
    const rs = landmarks[LM.rightShoulder]
    const wrists = [lw, rw].filter((w) => isVisible(w))
    if (wrists.length === 0) return { value, peakOk: false, formOk: true }

    const handsY = mean(wrists.map((w) => w.y))
    // Shoulder width gives a scale independent of the camera distance.
    const scale = isVisible(ls) && isVisible(rs) ? distance(ls, rs, aspect) : 0.15
    const tolerance = PULLUP_NOSE_TOLERANCE[strictness] * scale
    // Image y grows downwards: "nose above hands" means nose.y < handsY.
    return { value, peakOk: nose.y <= handsY + tolerance, formOk: true }
  },
}
