/** Renders a component inside the app providers, in a chosen language. */
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { SettingsProvider } from '../hooks/useSettings'
import { I18nProvider, type Language } from '../i18n'
import { DEFAULT_SETTINGS, type Settings } from '../lib/settings'

export function renderWithProviders(
  ui: ReactElement,
  { lang = 'fr', settings = {} }: { lang?: Language; settings?: Partial<Settings> } = {},
) {
  return render(
    <SettingsProvider initial={{ ...DEFAULT_SETTINGS, ...settings }}>
      <I18nProvider lang={lang}>{ui}</I18nProvider>
    </SettingsProvider>,
  )
}
