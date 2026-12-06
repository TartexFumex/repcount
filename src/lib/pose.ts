/**
 * Loads the MediaPipe Pose Landmarker and wraps it behind a tiny interface.
 *
 * The WASM runtime and the model files are served by the app itself (see
 * scripts/copy-mediapipe-wasm.mjs and public/models), never from a CDN, so
 * the service worker can cache them and the app works offline.
 */
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'
import type { Landmark } from './landmarks'
import type { ModelVariant } from './settings'

export interface PoseDetector {
  /** Which hardware runs the model. */
  delegate: 'GPU' | 'CPU'
  /** Detects the pose on the current video frame; null when nobody is seen. */
  detect(source: HTMLVideoElement, timestampMs: number): Landmark[] | null
  close(): void
}

/** URL of the MediaPipe WASM folder, relative to the app base path. */
export function wasmUrl(base: string = import.meta.env.BASE_URL): string {
  return `${base.replace(/\/?$/, '/')}mediapipe`
}

/** URL of a pose model file, relative to the app base path. */
export function modelUrl(variant: ModelVariant, base: string = import.meta.env.BASE_URL): string {
  return `${base.replace(/\/?$/, '/')}models/pose_landmarker_${variant}.task`
}

async function create(variant: ModelVariant): Promise<PoseDetector> {
  const fileset = await FilesetResolver.forVisionTasks(wasmUrl())
  const build = (delegate: 'GPU' | 'CPU') =>
    PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: modelUrl(variant), delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    })

  // The GPU (WebGL) delegate is much faster on phones; fall back to the CPU
  // (WASM) if the device or browser does not support it.
  let delegate: 'GPU' | 'CPU' = 'GPU'
  let landmarker: PoseLandmarker
  try {
    landmarker = await build('GPU')
  } catch {
    delegate = 'CPU'
    landmarker = await build('CPU')
  }

  let lastTimestamp = -1
  return {
    delegate,
    detect(source, timestampMs) {
      // MediaPipe requires strictly increasing timestamps in VIDEO mode.
      const ts = Math.max(timestampMs, lastTimestamp + 1)
      lastTimestamp = ts
      const result = landmarker.detectForVideo(source, ts)
      return (result.landmarks[0] as Landmark[] | undefined) ?? null
    },
    close() {
      landmarker.close()
    },
  }
}

/** One shared detector per model variant: loading takes a few seconds. */
const cache = new Map<ModelVariant, Promise<PoseDetector>>()

export function loadPoseDetector(variant: ModelVariant): Promise<PoseDetector> {
  let promise = cache.get(variant)
  if (!promise) {
    promise = create(variant)
    // Do not cache failures: allow "Try again" to really retry.
    promise.catch(() => cache.delete(variant))
    cache.set(variant, promise)
  }
  return promise
}
