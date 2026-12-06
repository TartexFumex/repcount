/**
 * Small 2D geometry helpers used to turn pose landmarks into joint angles.
 *
 * MediaPipe returns *normalized* coordinates: x and y are in [0, 1] relative
 * to the image width and height. On a non-square frame one unit of x is not
 * the same distance as one unit of y, so every helper takes the frame aspect
 * ratio (width / height) to compute angles in real proportions.
 */

/** A point in normalized image coordinates (origin top-left, y pointing down). */
export interface Point {
  x: number
  y: number
}

/** Converts a normalized point into a space where x and y share the same unit. */
function toSquare(p: Point, aspect: number): Point {
  return { x: p.x * aspect, y: p.y }
}

/**
 * Returns the angle ABC in degrees (0 to 180), i.e. the angle at vertex `b`
 * between the segments b→a and b→c. Returns NaN if a segment has zero length.
 *
 * @example angleAt(shoulder, elbow, wrist, 16 / 9) // elbow flexion angle
 */
export function angleAt(a: Point, b: Point, c: Point, aspect = 1): number {
  const A = toSquare(a, aspect)
  const B = toSquare(b, aspect)
  const C = toSquare(c, aspect)
  const v1x = A.x - B.x
  const v1y = A.y - B.y
  const v2x = C.x - B.x
  const v2y = C.y - B.y
  const n1 = Math.hypot(v1x, v1y)
  const n2 = Math.hypot(v2x, v2y)
  if (n1 === 0 || n2 === 0) return Number.NaN
  // Clamp to [-1, 1] to protect acos from floating-point overshoot.
  const cos = Math.min(1, Math.max(-1, (v1x * v2x + v1y * v2y) / (n1 * n2)))
  return (Math.acos(cos) * 180) / Math.PI
}

/** Euclidean distance between two normalized points, in height units. */
export function distance(a: Point, b: Point, aspect = 1): number {
  const A = toSquare(a, aspect)
  const B = toSquare(b, aspect)
  return Math.hypot(A.x - B.x, A.y - B.y)
}

/** Midpoint of two points. */
export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

/** Arithmetic mean of a list of numbers, NaN for an empty list. */
export function mean(values: readonly number[]): number {
  if (values.length === 0) return Number.NaN
  return values.reduce((sum, v) => sum + v, 0) / values.length
}
