/**
 * Common contract of the street workout static holds (L-sit, front lever…).
 *
 * Unlike repetition exercises, a hold is not counted: it is timed. For every
 * frame, a hold checks a list of simple criteria (arms straight, body
 * horizontal…). When all of them are met, the person is "in position" and
 * the HoldTimer runs. The list is also shown live, so the user knows what to
 * fix ("body not horizontal enough").
 */
import type { CameraView, FramingCheck, Strictness } from '../exercises/types'
import type { Landmark } from '../landmarks'

export type HoldId =
  | 'lsit'
  | 'frontlever'
  | 'handstand'
  | 'humanflag'
  /** Planche progression, from the easiest stage to the full planche. */
  | 'tuckplanche'
  | 'advtuckplanche'
  | 'planche'

/** Body checks a hold can require; each one has a label in the i18n files. */
export type CriterionKey =
  | 'armsStraight'
  | 'bodyStraight'
  | 'bodyHorizontal'
  | 'bodyVertical'
  | 'legsStraight'
  | 'legsHorizontal'
  | 'torsoUpright'
  | 'handsAbove'
  | 'handsBelow'
  | 'upsideDown'
  | 'armsStacked'
  | 'torsoHorizontal'
  | 'kneesBent'
  | 'hipsOpen'
  | 'feetUp'

export interface Criterion {
  key: CriterionKey
  ok: boolean
}

/** Result of one frame. */
export interface HoldCheck {
  /** True when every criterion is met. */
  inPosition: boolean
  criteria: Criterion[]
}

export interface HoldExercise {
  id: HoldId
  view: CameraView
  checkFraming(landmarks: readonly Landmark[]): FramingCheck
  /**
   * Checks the position on one frame; null when the needed landmarks are
   * not visible.
   * @param aspect frame width / height
   */
  evaluate(landmarks: readonly Landmark[], aspect: number, strictness: Strictness): HoldCheck | null
}
