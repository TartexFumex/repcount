/**
 * Audio, voice and haptic feedback, plus the screen wake lock.
 *
 * During a set the phone lies a few metres away: the user must know a rep
 * was counted without looking at the screen. Every function here degrades
 * gracefully when the browser does not support the underlying API.
 */

let audioContext: AudioContext | null = null

/**
 * Must be called from a user gesture (tap) once: browsers only allow audio
 * that was started by an interaction.
 */
export function unlockAudio(): void {
  try {
    audioContext ??= new AudioContext()
    if (audioContext.state === 'suspended') void audioContext.resume()
  } catch {
    audioContext = null
  }
}

/** Plays a short sine beep. */
export function beep(frequency = 880, durationMs = 120, volume = 0.25): void {
  const ctx = audioContext
  if (!ctx) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.frequency.value = frequency
  osc.type = 'sine'
  // Short fade in/out to avoid audible clicks.
  const now = ctx.currentTime
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(volume, now + 0.01)
  gain.gain.linearRampToValueAtTime(0, now + durationMs / 1000)
  osc.connect(gain).connect(ctx.destination)
  osc.start(now)
  osc.stop(now + durationMs / 1000 + 0.02)
}

/** BCP-47 voice tags for the supported languages. */
const VOICE_LANG = { fr: 'fr-FR', en: 'en-US' } as const

/** Speaks a short text; the previous utterance is cut so counts never queue up. */
export function speak(text: string, lang: keyof typeof VOICE_LANG): void {
  if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') return
  speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = VOICE_LANG[lang]
  utterance.rate = 1.15
  speechSynthesis.speak(utterance)
}

/** Short vibration (Android only; iOS ignores it). */
export function vibrate(pattern: number | number[] = 40): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern)
}

/**
 * Keeps the screen on while a set is running. Returns a release function.
 * The lock is automatically lost when the page is hidden, so it is
 * re-acquired when the page becomes visible again.
 */
export function keepScreenOn(): () => void {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return () => {}
  let sentinel: WakeLockSentinel | null = null
  let released = false
  const acquire = async () => {
    try {
      sentinel = await navigator.wakeLock.request('screen')
    } catch {
      sentinel = null // Denied, e.g. battery saver: not critical.
    }
  }
  const onVisibility = () => {
    if (!released && document.visibilityState === 'visible') void acquire()
  }
  void acquire()
  document.addEventListener('visibilitychange', onVisibility)
  return () => {
    released = true
    document.removeEventListener('visibilitychange', onVisibility)
    void sentinel?.release().catch(() => {})
  }
}
