/** Title of a screen opened from another one, with a back button. */
import { useI18n } from '../i18n'
import { BackIcon } from './Icons'

export function ScreenHead({ title, onBack }: { title: string; onBack: () => void }) {
  const { t } = useI18n()
  return (
    <header className="screen-head with-back">
      <button type="button" className="icon-btn" aria-label={t('common.back')} onClick={onBack}>
        <BackIcon />
      </button>
      <h1>{title}</h1>
    </header>
  )
}
