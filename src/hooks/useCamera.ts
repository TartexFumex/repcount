/** Opens the camera into a <video> element and closes it on unmount. */
import { useEffect, useRef, useState, type RefObject } from 'react'
import { classifyCameraError, openCamera, stopStream, type CameraErrorKind } from '../lib/camera'
import type { FacingMode } from '../lib/settings'

export type CameraStatus = 'starting' | 'ready' | 'error'

export interface CameraState {
  videoRef: RefObject<HTMLVideoElement | null>
  status: CameraStatus
  error: CameraErrorKind | null
  /** Re-opens the camera (after an error). */
  retry: () => void
}

/** Outcome of one camera request, tagged with the request it belongs to. */
interface Outcome {
  request: string
  status: 'ready' | 'error'
  error: CameraErrorKind | null
}

export function useCamera(facingMode: FacingMode): CameraState {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  // Each (camera, attempt) pair is a new request; until it settles the
  // status is "starting". Deriving it avoids resetting state in the effect.
  const request = `${facingMode}#${attempt}`

  useEffect(() => {
    const video = videoRef.current
    let stream: MediaStream | null = null
    let cancelled = false

    openCamera(facingMode)
      .then(async (s) => {
        if (cancelled) return stopStream(s)
        stream = s
        if (!video) return
        video.srcObject = s
        await video.play().catch(() => {}) // Autoplay of a muted inline video is allowed.
        // Wait for the first frame so videoWidth/videoHeight are known.
        if (video.readyState < 2) {
          await new Promise<void>((resolve) => video.addEventListener('loadeddata', () => resolve(), { once: true }))
        }
        if (!cancelled) setOutcome({ request, status: 'ready', error: null })
      })
      .catch((e: unknown) => {
        if (!cancelled) setOutcome({ request, status: 'error', error: classifyCameraError(e) })
      })

    return () => {
      cancelled = true
      stopStream(stream)
      if (video) video.srcObject = null
    }
  }, [facingMode, request])

  const current = outcome?.request === request ? outcome : null
  return {
    videoRef,
    status: current?.status ?? 'starting',
    error: current?.error ?? null,
    retry: () => setAttempt((a) => a + 1),
  }
}
