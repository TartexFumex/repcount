import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('speak', () => {
  it('cuts the previous utterance and uses the app language', async () => {
    const cancel = vi.fn()
    const speakFn = vi.fn()
    vi.stubGlobal('speechSynthesis', { cancel, speak: speakFn })
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        lang = ''
        rate = 1
        text: string
        constructor(text: string) {
          this.text = text
        }
      },
    )
    const { speak } = await import('./feedback')
    speak('12', 'fr')
    expect(cancel).toHaveBeenCalled()
    expect(speakFn.mock.calls[0][0]).toMatchObject({ text: '12', lang: 'fr-FR' })
    speak('Go', 'en')
    expect(speakFn.mock.calls[1][0]).toMatchObject({ lang: 'en-US' })
  })

  it('does nothing when speech synthesis is unavailable', async () => {
    vi.stubGlobal('speechSynthesis', undefined)
    const { speak } = await import('./feedback')
    expect(() => speak('1', 'en')).not.toThrow()
  })
})

describe('beep', () => {
  it('is silent until audio is unlocked by a tap', async () => {
    const ctor = vi.fn()
    vi.stubGlobal('AudioContext', ctor)
    const { beep } = await import('./feedback')
    expect(() => beep()).not.toThrow()
    expect(ctor).not.toHaveBeenCalled()
  })

  it('plays an oscillator once unlocked', async () => {
    const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() })
    const osc = { frequency: param(), type: '', connect: vi.fn((n) => n), start: vi.fn(), stop: vi.fn() }
    const gain = { gain: param(), connect: vi.fn((n) => n) }
    class FakeAudioContext {
      state = 'suspended'
      currentTime = 0
      destination = {}
      resume = vi.fn(async () => {})
      createOscillator = () => osc
      createGain = () => gain
    }
    vi.stubGlobal('AudioContext', FakeAudioContext)
    const { beep, unlockAudio } = await import('./feedback')
    unlockAudio()
    beep(440, 100)
    expect(osc.frequency.value).toBe(440)
    expect(osc.start).toHaveBeenCalled()
    expect(osc.stop).toHaveBeenCalled()
  })

  it('survives a browser without Web Audio', async () => {
    vi.stubGlobal('AudioContext', () => {
      throw new Error('unsupported')
    })
    const { beep, unlockAudio } = await import('./feedback')
    expect(() => unlockAudio()).not.toThrow()
    expect(() => beep()).not.toThrow()
  })
})

describe('vibrate', () => {
  it('forwards the pattern when supported', async () => {
    const vibrateFn = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: vibrateFn, configurable: true })
    const { vibrate } = await import('./feedback')
    vibrate([30, 60, 30])
    expect(vibrateFn).toHaveBeenCalledWith([30, 60, 30])
  })
})

describe('keepScreenOn', () => {
  it('acquires a wake lock, re-acquires it when the page is visible again, and releases it', async () => {
    const release = vi.fn(async () => {})
    const request = vi.fn(async () => ({ release }))
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
    const { keepScreenOn } = await import('./feedback')
    const stop = keepScreenOn()
    await Promise.resolve()
    expect(request).toHaveBeenCalledWith('screen')

    document.dispatchEvent(new Event('visibilitychange'))
    await Promise.resolve()
    expect(request).toHaveBeenCalledTimes(2)

    stop()
    await Promise.resolve()
    expect(release).toHaveBeenCalled()
    document.dispatchEvent(new Event('visibilitychange'))
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('ignores a refused wake lock', async () => {
    Object.defineProperty(navigator, 'wakeLock', {
      value: { request: vi.fn(async () => Promise.reject(new Error('battery saver'))) },
      configurable: true,
    })
    const { keepScreenOn } = await import('./feedback')
    const stop = keepScreenOn()
    await Promise.resolve()
    expect(() => stop()).not.toThrow()
  })
})
