/** Draws the detected skeleton on a canvas laid over the video. */
import { isVisible, SKELETON_CONNECTIONS, type Landmark } from './landmarks'

export interface SkeletonStyle {
  line: string
  joint: string
  /** Colour of the joints used by the current exercise. */
  highlight: string
}

export const DEFAULT_SKELETON_STYLE: SkeletonStyle = { line: '#2fe39a', joint: '#ffffff', highlight: '#e4432d' }

/**
 * Clears the canvas and draws the skeleton. The canvas has the same pixel
 * size as the video frame, so normalized coordinates map directly.
 */
export function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  landmarks: readonly Landmark[] | null,
  highlighted: ReadonlySet<number> = new Set(),
  style: SkeletonStyle = DEFAULT_SKELETON_STYLE,
): void {
  const { width, height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  if (!landmarks) return

  // Line width scales with the frame so the drawing looks the same on any camera.
  const unit = Math.max(2, Math.min(width, height) / 120)
  ctx.lineCap = 'round'
  ctx.lineWidth = unit * 1.6
  ctx.strokeStyle = style.line
  for (const [a, b] of SKELETON_CONNECTIONS) {
    const p = landmarks[a]
    const q = landmarks[b]
    if (!isVisible(p) || !isVisible(q)) continue
    ctx.beginPath()
    ctx.moveTo(p.x * width, p.y * height)
    ctx.lineTo(q.x * width, q.y * height)
    ctx.stroke()
  }

  const joints = new Set(SKELETON_CONNECTIONS.flat())
  for (const i of joints) {
    const p = landmarks[i]
    if (!isVisible(p)) continue
    ctx.beginPath()
    ctx.fillStyle = highlighted.has(i) ? style.highlight : style.joint
    ctx.arc(p.x * width, p.y * height, unit * (highlighted.has(i) ? 2.2 : 1.6), 0, Math.PI * 2)
    ctx.fill()
  }
}
