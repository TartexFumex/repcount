/** Camera access helpers. */
import type { FacingMode } from './settings'

/** Camera problems the UI knows how to explain. */
export type CameraErrorKind = 'denied' | 'notFound' | 'insecure' | 'inUse' | 'camera'

/** Maps a getUserMedia error to a user-facing category. */
export function classifyCameraError(error: unknown): CameraErrorKind {
  const name = error instanceof Error || error instanceof DOMException ? error.name : ''
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'denied'
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'notFound'
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return 'inUse'
    case 'InsecureContextError':
      return 'insecure'
    default:
      return 'camera'
  }
}

/** Opens the camera. Rejects with an Error named "InsecureContextError" on http. */
export async function openCamera(facingMode: FacingMode): Promise<MediaStream> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    const error = new Error('Camera requires a secure context')
    error.name = 'InsecureContextError'
    throw error
  }
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode,
      // 720p is plenty for pose estimation and keeps phones cool.
      width: { ideal: 1280 },
      height: { ideal: 720 },
      frameRate: { ideal: 30 },
    },
  })
}

/** Stops every track of a stream (turns the camera light off). */
export function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop())
}

/**
 * Average luminance (0 to 255) of RGBA pixels, using the Rec. 601 weights.
 * Used to warn the user when the room is too dark for reliable detection.
 */
export function averageLuminance(rgba: ArrayLike<number>): number {
  const pixels = Math.floor(rgba.length / 4)
  if (pixels === 0) return 0
  let sum = 0
  for (let i = 0; i < pixels * 4; i += 4) {
    sum += 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]
  }
  return sum / pixels
}

/** Below this average luminance, detection becomes unreliable. */
export const LOW_LIGHT_THRESHOLD = 60
