/** Keeps the browser's install prompt and exposes the invitation to show. */
import { useCallback, useEffect, useState } from 'react'
import { installOffer, isIos, isStandalone, type BeforeInstallPromptEvent, type InstallOffer } from '../lib/install'
import { useSettings } from './useSettings'

export interface InstallPromptState {
  offer: InstallOffer
  /** Opens the native install dialog (only when offer === 'prompt'). */
  install: () => Promise<void>
  /** Hides the invitation for INSTALL_SNOOZE_DAYS days. */
  dismiss: () => void
}

export function useInstallPrompt(fixedNow?: number): InstallPromptState {
  const { settings, update } = useSettings()
  // Read the clock once per mount (tests can pin it).
  const [now] = useState(() => fixedNow ?? Date.now())
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    const onPrompt = (event: Event) => {
      // Stop the browser's own mini-infobar: the app shows its own banner.
      event.preventDefault()
      setDeferred(event as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setDeferred(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const install = useCallback(async () => {
    if (!deferred) return
    await deferred.prompt()
    const choice = await deferred.userChoice.catch(() => ({ outcome: 'dismissed' as const }))
    // A prompt event can only be used once.
    setDeferred(null)
    if (choice.outcome === 'accepted') setInstalled(true)
    else update({ installDismissedAt: Date.now() })
  }, [deferred, update])

  const dismiss = useCallback(() => update({ installDismissedAt: Date.now() }), [update])

  const offer = installed
    ? null
    : installOffer({
        standalone: isStandalone(),
        canPrompt: deferred !== null,
        ios: isIos(),
        dismissedAt: settings.installDismissedAt,
        now,
      })
  return { offer, install, dismiss }
}
