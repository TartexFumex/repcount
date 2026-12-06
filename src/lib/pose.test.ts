import { beforeEach, describe, expect, it, vi } from 'vitest'

// MediaPipe cannot run in Node: replace it with a controllable fake.
const createFromOptions = vi.fn()
vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: { forVisionTasks: vi.fn(async (path: string) => ({ path })) },
  PoseLandmarker: { createFromOptions: (...args: unknown[]) => createFromOptions(...args) },
}))

const fakeLandmarker = (landmarks: unknown[][] = [[{ x: 0.5, y: 0.5, z: 0, visibility: 1 }]]) => ({
  detectForVideo: vi.fn(() => ({ landmarks, worldLandmarks: [] })),
  close: vi.fn(),
})

beforeEach(() => {
  vi.resetModules() // fresh detector cache for every test
  createFromOptions.mockReset()
})

describe('asset URLs', () => {
  it('serves the WASM runtime and models from the app itself', async () => {
    const { modelUrl, wasmUrl } = await import('./pose')
    expect(wasmUrl('/repcount/')).toBe('/repcount/mediapipe')
    expect(wasmUrl('/repcount')).toBe('/repcount/mediapipe')
    expect(modelUrl('lite', '/')).toBe('/models/pose_landmarker_lite.task')
    expect(modelUrl('full', '/repcount/')).toBe('/repcount/models/pose_landmarker_full.task')
  })
})

describe('loadPoseDetector', () => {
  it('uses the GPU delegate in VIDEO mode for one person', async () => {
    createFromOptions.mockResolvedValue(fakeLandmarker())
    const { loadPoseDetector } = await import('./pose')
    const detector = await loadPoseDetector('lite')
    expect(detector.delegate).toBe('GPU')
    expect(createFromOptions.mock.calls[0][1]).toMatchObject({
      runningMode: 'VIDEO',
      numPoses: 1,
      baseOptions: { delegate: 'GPU', modelAssetPath: expect.stringMatching(/pose_landmarker_lite\.task$/) },
    })
  })

  it('falls back to the CPU when the GPU is not available', async () => {
    createFromOptions.mockRejectedValueOnce(new Error('no WebGL')).mockResolvedValueOnce(fakeLandmarker())
    const { loadPoseDetector } = await import('./pose')
    expect((await loadPoseDetector('lite')).delegate).toBe('CPU')
  })

  it('loads each model only once', async () => {
    createFromOptions.mockResolvedValue(fakeLandmarker())
    const { loadPoseDetector } = await import('./pose')
    const [a, b] = await Promise.all([loadPoseDetector('lite'), loadPoseDetector('lite')])
    expect(a).toBe(b)
    await loadPoseDetector('full')
    expect(createFromOptions).toHaveBeenCalledTimes(2)
  })

  it('does not cache failures, so "Try again" really retries', async () => {
    createFromOptions.mockRejectedValue(new Error('offline'))
    const { loadPoseDetector } = await import('./pose')
    await expect(loadPoseDetector('lite')).rejects.toThrow('offline')
    createFromOptions.mockReset()
    createFromOptions.mockResolvedValue(fakeLandmarker())
    await expect(loadPoseDetector('lite')).resolves.toBeDefined()
  })

  it('returns the first person or null, with strictly increasing timestamps', async () => {
    const landmarker = fakeLandmarker()
    createFromOptions.mockResolvedValue(landmarker)
    const { loadPoseDetector } = await import('./pose')
    const detector = await loadPoseDetector('lite')
    const video = {} as HTMLVideoElement
    expect(detector.detect(video, 100)).toHaveLength(1)
    detector.detect(video, 100) // same timestamp
    detector.detect(video, 50) // older timestamp
    const stamps = landmarker.detectForVideo.mock.calls.map((c) => (c as unknown[])[1] as number)
    expect(stamps).toEqual([100, 101, 102])

    landmarker.detectForVideo.mockReturnValue({ landmarks: [], worldLandmarks: [] })
    expect(detector.detect(video, 200)).toBeNull()
    detector.close()
    expect(landmarker.close).toHaveBeenCalled()
  })
})
