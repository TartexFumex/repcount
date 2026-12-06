/**
 * Runs pose detection on every camera frame and draws the skeleton.
 *
 * Shared by the repetition and the hold workout screens. The loop uses
 * requestVideoFrameCallback when available (one call per new camera frame)
 * and falls back to requestAnimationFrame. The callback is read through a
 * ref, so changing it never restarts the loop.
 */
import { useEffect, useRef, type RefObject } from 'react'
import { averageLuminance, LOW_LIGHT_THRESHOLD } from '../lib/camera'
import { drawSkeleton } from '../lib/draw'
import type { Landmark } from '../lib/landmarks'
import type { PoseDetector } from '../lib/pose'

/** Loop statistics passed with every frame. */
export interface FrameStats {
  /** Frames processed per second, refreshed every second. */
  fps: number
  /** The image is too dark for reliable detection (checked every second). */
  lowLight: boolean
}

export type FrameHandler = (landmarks: Landmark[] | null, t: number, aspect: number, stats: FrameStats) => void

interface Options {
  videoRef: RefObject<HTMLVideoElement | null>
  canvasRef: RefObject<HTMLCanvasElement | null>
  /** True once the camera delivers frames. */
  ready: boolean
  detector: PoseDetector | null
  onFrame: FrameHandler
}

export function useFrameLoop({ videoRef, canvasRef, ready, detector, onFrame }: Options): void {
  const handlerRef = useRef(onFrame)
  useEffect(() => {
    handlerRef.current = onFrame
  }, [onFrame])

  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!ready || !detector || !video || !canvas) return
    const ctx = canvas.getContext('2d')
    // Tiny canvas used once per second to estimate the brightness.
    const probe = document.createElement('canvas')
    probe.width = 32
    probe.height = 18
    const probeCtx = probe.getContext('2d', { willReadFrequently: true })

    let stopped = false
    let handle = 0
    let frames = 0
    let windowStart = performance.now()
    let lastProbe = 0
    const stats: FrameStats = { fps: 0, lowLight: false }
    const useVideoFrames = 'requestVideoFrameCallback' in video

    const step = () => {
      if (stopped) return
      const now = performance.now()
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth
          canvas.height = video.videoHeight
        }
        let landmarks: Landmark[] | null = null
        try {
          landmarks = detector.detect(video, now)
        } catch (e) {
          console.warn('Pose detection failed on a frame', e)
        }
        if (ctx) drawSkeleton(ctx, landmarks)

        frames += 1
        if (now - windowStart >= 1000) {
          stats.fps = Math.round((frames * 1000) / (now - windowStart))
          frames = 0
          windowStart = now
        }
        if (probeCtx && now - lastProbe >= 1000) {
          lastProbe = now
          probeCtx.drawImage(video, 0, 0, probe.width, probe.height)
          stats.lowLight =
            averageLuminance(probeCtx.getImageData(0, 0, probe.width, probe.height).data) < LOW_LIGHT_THRESHOLD
        }
        handlerRef.current(landmarks, now, video.videoWidth / video.videoHeight, stats)
      }
      schedule()
    }
    const schedule = () => {
      handle = useVideoFrames ? video.requestVideoFrameCallback(step) : requestAnimationFrame(step)
    }
    schedule()
    return () => {
      stopped = true
      if (useVideoFrames) video.cancelVideoFrameCallback(handle)
      else cancelAnimationFrame(handle)
    }
  }, [ready, detector, videoRef, canvasRef])
}
