/**
 * Geometric building blocks shared by the holds.
 *
 * Tolerances are given for the "normal" strictness and scaled by
 * TOLERANCE_FACTOR: easy accepts larger deviations, strict smaller ones.
 */
import type { Strictness } from '../exercises/types'
import type { Point } from '../geometry'
import { angleAt } from '../geometry'

export const TOLERANCE_FACTOR: Record<Strictness, number> = { easy: 1.4, normal: 1, strict: 0.7 }

/** Base tolerances in degrees (normal strictness). */
export const TOLERANCE = {
  /** A joint is "straight" if its angle is at least 180° minus this. */
  straightJoint: 25,
  /** Arms are "straight" if the elbow angle is at least 180° minus this. */
  straightArm: 30,
  /** A segment is "horizontal" if it is tilted by at most this. */
  horizontal: 15,
  /** Legs count as horizontal in an L-sit if tilted by at most this. */
  legsHorizontal: 20,
  /** A segment is "vertical" if it is at most this far from vertical. */
  vertical: 15,
  /** Torso counts as upright (L-sit) if at most this far from vertical. */
  torsoUpright: 25,
  /** Back (shoulder -> hip) counts as horizontal in a tuck planche if tilted by at most this. */
  tuckTorso: 30,
  /** Same for the advanced tuck planche, whose back must be flatter. */
  advTuckTorso: 20,
} as const

/**
 * Planche stage boundaries, in degrees. They describe WHICH stage is held,
 * so they do not depend on the strictness, except HIPS_OPEN_MARGIN.
 */
export const PLANCHE_STAGE = {
  /** Knees count as bent (tuck stages) below this knee angle. */
  kneesBentMax: 135,
  /** Advanced tuck: hip angle (shoulder-hip-knee) of at least 90° minus margin × strictness factor. */
  hipsOpenMin: 90,
  hipsOpenMargin: 15,
  /** Feet are off the floor when the ankle is higher than the wrist by this fraction of the arm length. */
  feetUpRatio: 0.15,
} as const

/**
 * Tilt of the segment a -> b relative to the horizontal, in degrees:
 * 0 = horizontal, 90 = vertical. Corrects normalized coordinates with the
 * frame aspect ratio.
 */
export function inclination(a: Point, b: Point, aspect = 1): number {
  const dx = Math.abs((b.x - a.x) * aspect)
  const dy = Math.abs(b.y - a.y)
  if (dx === 0 && dy === 0) return Number.NaN
  return (Math.atan2(dy, dx) * 180) / Math.PI
}

/** True if the angle ABC is close enough to 180°. */
export function isStraight(a: Point, b: Point, c: Point, aspect: number, tolerance: number, s: Strictness): boolean {
  return angleAt(a, b, c, aspect) >= 180 - tolerance * TOLERANCE_FACTOR[s]
}

export function isHorizontal(a: Point, b: Point, aspect: number, tolerance: number, s: Strictness): boolean {
  return inclination(a, b, aspect) <= tolerance * TOLERANCE_FACTOR[s]
}

export function isVertical(a: Point, b: Point, aspect: number, tolerance: number, s: Strictness): boolean {
  return inclination(a, b, aspect) >= 90 - tolerance * TOLERANCE_FACTOR[s]
}
