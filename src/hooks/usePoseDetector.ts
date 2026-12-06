/** Loads the pose model (shared between screens, loaded once per variant). */
import { useEffect, useState } from 'react'
import { loadPoseDetector, type PoseDetector } from '../lib/pose'
import type { ModelVariant } from '../lib/settings'

export type DetectorStatus = 'loading' | 'ready' | 'error'

interface Outcome {
  request: string
  detector: PoseDetector | null
}

export function usePoseDetector(variant: ModelVariant, loader = loadPoseDetector) {
  const [attempt, setAttempt] = useState(0)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  // A new variant or a retry is a new request: "loading" until it settles.
  const request = `${variant}#${attempt}`

  useEffect(() => {
    let cancelled = false
    loader(variant)
      .then((detector) => {
        if (!cancelled) setOutcome({ request, detector })
      })
      .catch((e: unknown) => {
        console.error('Pose model failed to load', e)
        if (!cancelled) setOutcome({ request, detector: null })
      })
    return () => {
      cancelled = true
    }
  }, [variant, request, loader])

  const current = outcome?.request === request ? outcome : null
  const status: DetectorStatus = !current ? 'loading' : current.detector ? 'ready' : 'error'
  return { detector: current?.detector ?? null, status, retry: () => setAttempt((a) => a + 1) }
}
