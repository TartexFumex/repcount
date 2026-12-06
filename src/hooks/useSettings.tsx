/** React context exposing the settings and a function to update them. */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { DEFAULT_SETTINGS, loadSettings, sanitizeSettings, saveSettings, type Settings } from '../lib/settings'

interface SettingsContextValue {
  settings: Settings
  /** Merges a partial update, validates it and persists it. */
  update: (patch: Partial<Settings>) => void
  /** Restores the defaults (keeps `guideSeen` and `installDismissedAt`). */
  reset: () => void
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function SettingsProvider({ children, initial }: { children: ReactNode; initial?: Settings }) {
  const [settings, setSettings] = useState<Settings>(() => initial ?? loadSettings())

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = sanitizeSettings({ ...prev, ...patch })
      saveSettings(next)
      return next
    })
  }, [])

  const reset = useCallback(() => {
    setSettings((prev) => {
      const next = { ...DEFAULT_SETTINGS, guideSeen: prev.guideSeen, installDismissedAt: prev.installDismissedAt }
      saveSettings(next)
      return next
    })
  }, [])

  const value = useMemo(() => ({ settings, update, reset }), [settings, update, reset])
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used inside <SettingsProvider>')
  return ctx
}
