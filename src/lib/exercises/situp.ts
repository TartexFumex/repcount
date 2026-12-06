/**
 * Sit-ups and full crunches, filmed from the side.
 *
 * Signal: hip angle (shoulder - hip - knee). Lying with bent knees it is
 * about 130-150°; sitting up it closes to about 50-70°.
 * No posture check: the hip angle already proves the torso came up.
 */
import { angleAt } from '../geometry'
import { bestSide, isVisible, missingParts, SIDES, type SideIndices } from '../landmarks'
import type { Exercise, Strictness } from './types'

const PARTS: (keyof SideIndices)[] = ['shoulder', 'hip', 'knee']

/** Hip angle to reach at the top of the sit-up, per strictness. */
export const SITUP_PEAK: Record<Strictness, number> = { easy: 85, normal: 75, strict: 65 }

export const situp: Exercise = {
  id: 'situp',
  view: 'side',
  signalLabel: 'hip',

  thresholds: (strictness) => ({
    restAbove: 115,
    peakBelow: SITUP_PEAK[strictness],
    attemptMargin: 10,
    minRepMs: 500,
  }),

  checkFraming(landmarks) {
    const side = bestSide(landmarks, PARTS)
    const missing = missingParts(landmarks, side, PARTS)
    return { ok: missing.length === 0, missing }
  },

  measure(landmarks, aspect) {
    const side = SIDES[bestSide(landmarks, PARTS)]
    const shoulder = landmarks[side.shoulder]
    const hip = landmarks[side.hip]
    const knee = landmarks[side.knee]
    if (!isVisible(shoulder) || !isVisible(hip) || !isVisible(knee)) return null
    return { value: angleAt(shoulder, hip, knee, aspect), peakOk: true, formOk: true }
  },
}
