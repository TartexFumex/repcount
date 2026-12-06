import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, loadSettings, sanitizeSettings, saveSettings, STORAGE_KEY } from './settings'

describe('sanitizeSettings', () => {
  it('returns the defaults for anything that is not an object', () => {
    for (const raw of [null, undefined, 42, 'x', true]) expect(sanitizeSettings(raw)).toEqual(DEFAULT_SETTINGS)
  })

  it('keeps valid values', () => {
    const custom = { ...DEFAULT_SETTINGS, language: 'en', target: 12, voice: false, strictness: 'strict', model: 'full' }
    expect(sanitizeSettings(custom)).toEqual(custom)
  })

  it('replaces invalid values field by field', () => {
    const s = sanitizeSettings({ language: 'de', strictness: 'insane', voice: 'yes', model: 3, facingMode: 'up' })
    expect(s.language).toBe('auto')
    expect(s.strictness).toBe('normal')
    expect(s.voice).toBe(true)
    expect(s.model).toBe('lite')
    expect(s.facingMode).toBe('user')
  })

  it('clamps and rounds numbers', () => {
    expect(sanitizeSettings({ target: 0 }).target).toBe(1)
    expect(sanitizeSettings({ target: 9999 }).target).toBe(200)
    expect(sanitizeSettings({ target: 12.6 }).target).toBe(13)
    expect(sanitizeSettings({ rest: -5 }).rest).toBe(0)
    expect(sanitizeSettings({ countdown: Number.NaN }).countdown).toBe(DEFAULT_SETTINGS.countdown)
    expect(sanitizeSettings({ countdown: '7' }).countdown).toBe(DEFAULT_SETTINGS.countdown)
  })
})

describe('loadSettings / saveSettings', () => {
  it('round-trips through localStorage', () => {
    const custom = { ...DEFAULT_SETTINGS, target: 33, language: 'fr' as const }
    saveSettings(custom)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(custom)
    expect(loadSettings()).toEqual(custom)
  })

  it('returns the defaults when nothing is stored', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it('survives corrupted JSON', () => {
    localStorage.setItem(STORAGE_KEY, '{not json')
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it('survives an unavailable storage', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('quota')
      },
    }
    expect(loadSettings(broken)).toEqual(DEFAULT_SETTINGS)
    expect(() => saveSettings(DEFAULT_SETTINGS, broken)).not.toThrow()
  })
})
