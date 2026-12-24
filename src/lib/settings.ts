/**
 * User settings, persisted in localStorage.
 *
 * Settings are small, synchronous and per-device, so localStorage is enough.
 * Everything read back from storage is validated: a corrupted or outdated
 * value silently falls back to the default instead of breaking the app.
 */
import type { Strictness } from './exercises'

export type LanguageSetting = 'auto' | 'fr' | 'en'
export type ModelVariant = 'lite' | 'full'
export type FacingMode = 'user' | 'environment'

export interface Settings {
  language: LanguageSetting
  /** Target number of reps per set. */
  target: number
  /** Target duration of a street workout hold, in seconds. */
  holdTarget: number
  voice: boolean
  beep: boolean
  vibrate: boolean
  keepAwake: boolean
  strictness: Strictness
  model: ModelVariant
  facingMode: FacingMode
  /** Seconds of countdown before a set starts counting. */
  countdown: number
  /** Seconds of rest between two sets. */
  rest: number
  /** Seconds without activity before a set ends by itself, 0 = never. */
  autoFinish: number
  /** Camera in ready-made workouts; a custom workout has its own choice. */
  presetCamera: boolean
  /** Whether the setup guide banner was dismissed / the guide was opened. */
  guideSeen: boolean
  /** When the "install the app" banner was last dismissed (epoch ms, 0 = never). */
  installDismissedAt: number
}

export const DEFAULT_SETTINGS: Settings = {
  language: 'auto',
  target: 20,
  holdTarget: 30,
  voice: true,
  beep: true,
  vibrate: true,
  keepAwake: true,
  strictness: 'normal',
  model: 'lite',
  facingMode: 'user',
  countdown: 5,
  rest: 90,
  autoFinish: 10,
  presetCamera: false,
  guideSeen: false,
  installDismissedAt: 0,
}

/** Allowed ranges for numeric settings. */
export const LIMITS = {
  target: { min: 1, max: 200 },
  holdTarget: { min: 5, max: 600 },
  countdown: { min: 0, max: 30 },
  rest: { min: 0, max: 600 },
  autoFinish: { min: 0, max: 60 },
  installDismissedAt: { min: 0, max: Number.MAX_SAFE_INTEGER },
} as const

export const STORAGE_KEY = 'repcount.settings.v1'

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function int(value: unknown, range: { min: number; max: number }, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(range.max, Math.max(range.min, Math.round(value)))
}

/** Turns any unknown value into valid Settings, field by field. */
export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const d = DEFAULT_SETTINGS
  return {
    language: oneOf(r.language, ['auto', 'fr', 'en'], d.language),
    target: int(r.target, LIMITS.target, d.target),
    holdTarget: int(r.holdTarget, LIMITS.holdTarget, d.holdTarget),
    voice: bool(r.voice, d.voice),
    beep: bool(r.beep, d.beep),
    vibrate: bool(r.vibrate, d.vibrate),
    keepAwake: bool(r.keepAwake, d.keepAwake),
    strictness: oneOf(r.strictness, ['easy', 'normal', 'strict'], d.strictness),
    model: oneOf(r.model, ['lite', 'full'], d.model),
    facingMode: oneOf(r.facingMode, ['user', 'environment'], d.facingMode),
    countdown: int(r.countdown, LIMITS.countdown, d.countdown),
    rest: int(r.rest, LIMITS.rest, d.rest),
    autoFinish: int(r.autoFinish, LIMITS.autoFinish, d.autoFinish),
    presetCamera: bool(r.presetCamera, d.presetCamera),
    guideSeen: bool(r.guideSeen, d.guideSeen),
    installDismissedAt: int(r.installDismissedAt, LIMITS.installDismissedAt, d.installDismissedAt),
  }
}

/** Reads the settings; never throws (private mode, quota, bad JSON…). */
export function loadSettings(storage: Pick<Storage, 'getItem'> = localStorage): Settings {
  try {
    const text = storage.getItem(STORAGE_KEY)
    return sanitizeSettings(text ? JSON.parse(text) : null)
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

/** Writes the settings; failures are ignored (the app keeps working). */
export function saveSettings(settings: Settings, storage: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Storage may be unavailable (private browsing): settings stay in memory.
  }
}
