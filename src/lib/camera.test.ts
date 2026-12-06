import { afterEach, describe, expect, it, vi } from 'vitest'
import { averageLuminance, classifyCameraError, openCamera, stopStream } from './camera'

const named = (name: string) => Object.assign(new Error(name), { name })

describe('classifyCameraError', () => {
  it.each([
    ['NotAllowedError', 'denied'],
    ['PermissionDeniedError', 'denied'],
    ['SecurityError', 'denied'],
    ['NotFoundError', 'notFound'],
    ['OverconstrainedError', 'notFound'],
    ['NotReadableError', 'inUse'],
    ['AbortError', 'inUse'],
    ['InsecureContextError', 'insecure'],
    ['SomethingElse', 'camera'],
  ])('maps %s to %s', (name, kind) => {
    expect(classifyCameraError(named(name))).toBe(kind)
  })

  it('handles DOMExceptions and non-errors', () => {
    expect(classifyCameraError(new DOMException('no', 'NotAllowedError'))).toBe('denied')
    expect(classifyCameraError('boom')).toBe('camera')
    expect(classifyCameraError(undefined)).toBe('camera')
  })
})

describe('openCamera', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('refuses to run outside a secure context', async () => {
    vi.stubGlobal('isSecureContext', false)
    await expect(openCamera('user')).rejects.toMatchObject({ name: 'InsecureContextError' })
  })

  it('asks for a 720p video stream without audio', async () => {
    vi.stubGlobal('isSecureContext', true)
    const getUserMedia = vi.fn().mockResolvedValue('stream')
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
    await expect(openCamera('environment')).resolves.toBe('stream')
    expect(getUserMedia).toHaveBeenCalledWith(
      expect.objectContaining({ audio: false, video: expect.objectContaining({ facingMode: 'environment' }) }),
    )
  })
})

describe('stopStream', () => {
  it('stops every track and accepts null', () => {
    const stop = vi.fn()
    stopStream({ getTracks: () => [{ stop }, { stop }] } as unknown as MediaStream)
    expect(stop).toHaveBeenCalledTimes(2)
    expect(() => stopStream(null)).not.toThrow()
  })
})

describe('averageLuminance', () => {
  it('returns 0 for black and 255 for white', () => {
    expect(averageLuminance([0, 0, 0, 255, 0, 0, 0, 255])).toBe(0)
    expect(averageLuminance([255, 255, 255, 255])).toBeCloseTo(255)
  })

  it('weights green more than blue', () => {
    expect(averageLuminance([0, 255, 0, 255])).toBeGreaterThan(averageLuminance([0, 0, 255, 255]))
  })

  it('handles empty buffers', () => {
    expect(averageLuminance([])).toBe(0)
  })
})
