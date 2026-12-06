import { describe, expect, it } from 'vitest'
import { INSTALL_SNOOZE_DAYS, installOffer, isIos, isStandalone, type InstallContext } from './install'

const DAY = 24 * 60 * 60 * 1000
const base: InstallContext = { standalone: false, canPrompt: false, ios: false, dismissedAt: 0, now: 100 * DAY }

describe('installOffer', () => {
  it('offers the native prompt when the browser provides one', () => {
    expect(installOffer({ ...base, canPrompt: true })).toBe('prompt')
  })

  it('explains the manual steps on iOS', () => {
    expect(installOffer({ ...base, ios: true })).toBe('ios')
  })

  it('prefers the native prompt when both are possible', () => {
    expect(installOffer({ ...base, ios: true, canPrompt: true })).toBe('prompt')
  })

  it('shows nothing when the browser cannot install the app', () => {
    expect(installOffer(base)).toBeNull()
  })

  it('shows nothing once installed', () => {
    expect(installOffer({ ...base, standalone: true, canPrompt: true, ios: true })).toBeNull()
  })

  it(`stays hidden for ${INSTALL_SNOOZE_DAYS} days after "Not now", then comes back`, () => {
    const dismissedAt = base.now
    expect(installOffer({ ...base, canPrompt: true, dismissedAt, now: dismissedAt + DAY })).toBeNull()
    expect(installOffer({ ...base, canPrompt: true, dismissedAt, now: dismissedAt + (INSTALL_SNOOZE_DAYS - 1) * DAY })).toBeNull()
    expect(installOffer({ ...base, canPrompt: true, dismissedAt, now: dismissedAt + INSTALL_SNOOZE_DAYS * DAY })).toBe('prompt')
  })
})

describe('platform detection', () => {
  it.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1', 5, true],
    ['Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', 5, true],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 5, true], // iPadOS
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 0, false], // real Mac
    ['Mozilla/5.0 (Linux; Android 15; SM-A566B) Chrome/141.0 Mobile Safari/537.36', 5, false], // Galaxy A56
  ])('isIos(%s, %i) = %s', (ua, touch, expected) => {
    expect(isIos(ua, touch)).toBe(expected)
  })

  it('detects the standalone display mode', () => {
    const win = (matches: boolean, standalone?: boolean) =>
      ({ matchMedia: () => ({ matches }), navigator: { standalone } }) as unknown as Window
    expect(isStandalone(win(true))).toBe(true)
    expect(isStandalone(win(false))).toBe(false)
    expect(isStandalone(win(false, true))).toBe(true) // old iOS
    expect(isStandalone({ navigator: {} } as unknown as Window)).toBe(false) // no matchMedia
  })
})
