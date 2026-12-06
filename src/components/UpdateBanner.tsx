/** Banner shown when a new version is available or offline mode is ready. */
import { useI18n } from '../i18n'

interface Props {
  needRefresh: boolean
  offlineJustReady: boolean
  onUpdate: () => void
  onDismiss: () => void
}

export function UpdateBanner({ needRefresh, offlineJustReady, onUpdate, onDismiss }: Props) {
  const { t } = useI18n()
  if (!needRefresh && !offlineJustReady) return null
  return (
    <div className="banner" role="status">
      <span>{needRefresh ? t('update.available') : t('update.offlineReady')}</span>
      {needRefresh && (
        <button type="button" className="btn small" onClick={onUpdate}>
          {t('update.reload')}
        </button>
      )}
      <button type="button" className="btn small ghost" onClick={onDismiss}>
        {t('common.close')}
      </button>
    </div>
  )
}
