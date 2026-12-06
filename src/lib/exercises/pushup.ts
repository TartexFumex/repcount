/**
 * Push-ups, filmed from the side.
 *
 * Signal: elbow angle (shoulder - elbow - wrist), ~170° arms straight and
 * ~70-90° at the bottom.
 * Posture: the body must stay straight, measured by the shoulder - hip -
 * ankle angle. Sagging or raised hips reject the repetition.
 */
import { angleAt } from '../geometry'
import { bestSide, isVisible, missingParts, SIDES, type SideIndices } from '../landmarks'
import type { Exercise, Strictness } from './types'

/** Landmarks that must be visible on the side facing the camera. */
const PARTS: (keyof SideIndices)[] = ['shoulder', 'elbow', 'wrist', 'hip', 'ankle']

/** Elbow angle to reach at the bottom, per strictness. */
export const PUSHUP_PEAK: Record<Strictness, number> = { easy: 110, normal: 100, strict: 90 }

/** Minimum body-line angle (180° = perfectly straight), per strictness. */
export const PUSHUP_BODY_LINE: Record<Strictness, number> = { easy: 130, normal: 145, strict: 155 }

export const pushup: Exercise = {
  id: 'pushup',
  view: 'side',
  signalLabel: 'elbow',

  thresholds: (strictness) => ({
    restAbove: 150,
    peakBelow: PUSHUP_PEAK[strictness],
    attemptMargin: 15,
    minRepMs: 400,
  }),

  checkFraming(landmarks) {
    const side = bestSide(landmarks, PARTS)
    const missing = missingParts(landmarks, side, PARTS)
    return { ok: missing.length === 0, missing }
  },

  measure(landmarks, aspect, strictness) {
    const side = SIDES[bestSide(landmarks, PARTS)]
    const shoulder = landmarks[side.shoulder]
    const elbow = landmarks[side.elbow]
    const wrist = landmarks[side.wrist]
    if (!isVisible(shoulder) || !isVisible(elbow) || !isVisible(wrist)) return null

    const value = angleAt(shoulder, elbow, wrist, aspect)
    const hip = landmarks[side.hip]
    const ankle = landmarks[side.ankle]
    // If the legs are not visible we cannot judge the posture: do not
    // penalise the user for a framing issue, just skip the form check.
    if (!isVisible(hip) || !isVisible(ankle)) return { value, peakOk: true, formOk: true }

    const bodyLine = angleAt(shoulder, hip, ankle, aspect)
    return {
      value,
      peakOk: true,
      formOk: bodyLine >= PUSHUP_BODY_LINE[strictness],
      formValue: bodyLine,
    }
  },
}
