/** Invitation to install the app on the home screen. */
import { useI18n } from '../i18n'
import type { InstallPromptState } from '../hooks/useInstallPrompt'

export function InstallBanner({ offer, install, dismiss }: InstallPromptState) {
  const { t } = useI18n()
  if (!offer) return null
  return (
    <section className="install" aria-labelledby="install-title">
      <div className="install-icon" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="2" width="12" height="20" rx="3" />
          <path d="M12 7v7M9 11l3 3 3-3M10 18h4" />
        </svg>
      </div>
      <div className="install-text">
        <h2 id="install-title">{t('install.title')}</h2>
        <p>{t('install.body')}</p>
        {offer === 'ios' && <p className="small">{t('install.ios')}</p>}
        <div className="install-actions">
          {offer === 'prompt' && (
            <button type="button" className="btn small" onClick={() => void install()}>
              {t('install.button')}
            </button>
          )}
          <button type="button" className="btn small ghost" onClick={dismiss}>
            {t('install.later')}
          </button>
        </div>
      </div>
    </section>
  )
}
