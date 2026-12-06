/**
 * "Install the app" invitation logic.
 *
 * - Chrome / Edge / Samsung Internet (Android, desktop) fire a
 *   `beforeinstallprompt` event when the PWA is installable. The app keeps it
 *   and shows its own banner; tapping "Install" opens the native dialog.
 * - Safari on iPhone / iPad has no such event: the banner explains the
 *   "Share > Add to Home Screen" steps instead.
 * - Nothing is shown when the app already runs installed (standalone), or
 *   for a while after the user tapped "Not now".
 */

/** Non-standard event fired by Chromium browsers (not in TypeScript's DOM lib). */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>
}

/** How long the banner stays hidden after "Not now". */
export const INSTALL_SNOOZE_DAYS = 14
const DAY_MS = 24 * 60 * 60 * 1000

/** What the banner should offer. */
export type InstallOffer = 'prompt' | 'ios' | null

export interface InstallContext {
  /** The app already runs as an installed app. */
  standalone: boolean
  /** A `beforeinstallprompt` event is available. */
  canPrompt: boolean
  /** Running on iOS / iPadOS (Safari cannot prompt). */
  ios: boolean
  /** When the user last tapped "Not now" (epoch ms, 0 = never). */
  dismissedAt: number
  now: number
}

/** Decides which invitation to show, if any. */
export function installOffer(ctx: InstallContext): InstallOffer {
  if (ctx.standalone) return null
  if (ctx.dismissedAt > 0 && ctx.now - ctx.dismissedAt < INSTALL_SNOOZE_DAYS * DAY_MS) return null
  if (ctx.canPrompt) return 'prompt'
  if (ctx.ios) return 'ios'
  return null
}

/** True when the page runs as an installed app (home screen icon). */
export function isStandalone(win: Window = window): boolean {
  const media = typeof win.matchMedia === 'function' && win.matchMedia('(display-mode: standalone)').matches
  // Older iOS versions expose a non-standard navigator.standalone flag.
  const iosStandalone = (win.navigator as Navigator & { standalone?: boolean }).standalone === true
  return media || iosStandalone
}

/** True on iPhone, iPod and iPad (including iPadOS, which reports "Macintosh"). */
export function isIos(userAgent: string = navigator.userAgent, maxTouchPoints: number = navigator.maxTouchPoints ?? 0): boolean {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return true
  return /Macintosh/i.test(userAgent) && maxTouchPoints > 1
}
