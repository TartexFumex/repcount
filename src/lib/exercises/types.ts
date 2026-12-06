/**
 * Common contract implemented by every exercise.
 *
 * An exercise turns the 33 pose landmarks of one video frame into a single
 * scalar signal (see RepCounter) plus posture checks. Keeping this logic pure
 * (no React, no camera, no MediaPipe) makes it fully unit-testable.
 */
import type { CounterThresholds } from '../repCounter'
import type { BodyPart, Landmark } from '../landmarks'

export type ExerciseId = 'pushup' | 'situp' | 'pullup' | 'jumpingjack'

/** How demanding the counter is about range of motion and posture. */
export type Strictness = 'easy' | 'normal' | 'strict'

/** Where the phone must film the person from. */
export type CameraView = 'side' | 'front'

/** Output of an exercise for one frame. */
export interface Measurement {
  /** Main signal fed to the RepCounter (degrees). */
  value: number
  /** Extra condition at the peak of the movement (see CounterSample). */
  peakOk: boolean
  /** Posture check for this frame (see CounterSample). */
  formOk: boolean
  /** Optional secondary angle shown in the UI (e.g. body line). */
  formValue?: number
}

/** Result of the "is the person correctly framed?" check. */
export interface FramingCheck {
  /** True when every landmark needed for counting is visible. */
  ok: boolean
  /** Body parts that are not detected, to explain what is wrong. */
  missing: BodyPart[]
}

export interface Exercise {
  id: ExerciseId
  /** Recommended camera placement. */
  view: CameraView
  /** Name of the joint behind the main signal, used to label it in the UI. */
  signalLabel: 'elbow' | 'hip' | 'shoulder'
  /**
   * Converts a signal value into the angle shown to the user. Defaults to the
   * identity; jumping jacks count on 180° minus the arm elevation, but show
   * the arm elevation itself, which is easier to understand.
   */
  toDisplay?: (value: number) => number
  /** State machine thresholds for a strictness level. */
  thresholds(strictness: Strictness): CounterThresholds
  /** Checks that the person is correctly framed. */
  checkFraming(landmarks: readonly Landmark[]): FramingCheck
  /**
   * Computes the measurement for one frame, or null when the needed
   * landmarks are not visible (the counter then simply waits).
   * @param aspect width / height of the video frame
   */
  measure(landmarks: readonly Landmark[], aspect: number, strictness: Strictness): Measurement | null
}
