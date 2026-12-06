import { describe, expect, it, vi } from 'vitest'
import { pushupPose } from '../test/poses'
import { drawSkeleton } from './draw'
import { LM } from './landmarks'

function fakeContext(width = 1280, height = 720) {
  return {
    canvas: { width, height },
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    lineCap: '',
    lineWidth: 0,
    strokeStyle: '',
    fillStyle: '',
  }
}

describe('drawSkeleton', () => {
  it('only clears the canvas when nobody is detected', () => {
    const ctx = fakeContext()
    drawSkeleton(ctx as unknown as CanvasRenderingContext2D, null)
    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 1280, 720)
    expect(ctx.stroke).not.toHaveBeenCalled()
  })

  it('draws only the visible bones and joints, in pixels', () => {
    const ctx = fakeContext()
    const pose = pushupPose(170)
    drawSkeleton(ctx as unknown as CanvasRenderingContext2D, pose)
    // Visible side only: shoulder-elbow, elbow-wrist, shoulder-hip, hip-knee, knee-ankle.
    expect(ctx.stroke).toHaveBeenCalledTimes(5)
    expect(ctx.arc).toHaveBeenCalledTimes(6)
    const [x, y] = ctx.moveTo.mock.calls[0]
    expect(x).toBeGreaterThan(1)
    expect(y).toBeGreaterThan(1)
  })

  it('highlights the requested joints', () => {
    const ctx = fakeContext()
    const fills: string[] = []
    ctx.fill.mockImplementation(() => fills.push(ctx.fillStyle))
    drawSkeleton(ctx as unknown as CanvasRenderingContext2D, pushupPose(170), new Set([LM.leftElbow]))
    expect(fills.filter((f) => f === '#e4432d')).toHaveLength(1)
  })
})
