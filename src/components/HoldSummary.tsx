/** End-of-set summary of a street workout hold. */
import { formatHold } from '../lib/activities'
import type { HoldId } from '../lib/holds/types'
import { formatDuration } from '../lib/setStats'
import { useI18n } from '../i18n'
import { Bib } from './Bib'

/** What a timed set produced. */
export interface HoldSetStats {
  bestMs: number
  totalMs: number
  holds: number
  durationMs: number
}

interface Props {
  hold: HoldId
  setNumber: number
  stats: HoldSetStats
  /** Target in seconds. */
  target: number
  restSeconds: number
  onRest: () => void
  onNextNow: () => void
  onFinish: () => void
}

export function HoldSummary({ hold, setNumber, stats, target, restSeconds, onRest, onNextNow, onFinish }: Props) {
  const { t } = useI18n()
  const targetLabel = formatHold(target * 1000)
  return (
    <section className="summary" aria-labelledby="hold-summary-title">
      <Bib title={t('summary.title', { n: setNumber, exercise: t(`exercise.${hold}`) })} titleId="hold-summary-title">
        <p className="summary-count" data-len={formatHold(stats.bestMs).length} data-testid="summary-hold">
          {formatHold(stats.bestMs)}
        </p>
        <p className="result">
          {stats.bestMs >= target * 1000 ? <span className="stamp">{t('summary.targetReached')}</span> : t('hold.target', { time: targetLabel })}
        </p>
        {stats.holds === 0 && <p className="small">{t('hold.none')}</p>}
        <div className="tear" aria-hidden="true" />
        <dl className="stats">
          <div>
            <dt>{t('hold.total')}</dt>
            <dd>{formatHold(stats.totalMs)}</dd>
          </div>
          <div>
            <dt>{t('hold.count')}</dt>
            <dd data-testid="summary-holds">{stats.holds}</dd>
          </div>
          <div>
            <dt>{t('summary.duration')}</dt>
            <dd>{formatDuration(stats.durationMs)}</dd>
          </div>
        </dl>
      </Bib>
      <div className="actions">
        {restSeconds > 0 ? (
          <button type="button" className="btn" onClick={onRest}>
            {t('summary.restThen', { time: formatDuration(restSeconds * 1000), n: setNumber + 1 })}
          </button>
        ) : (
          <button type="button" className="btn" onClick={onNextNow}>
            {t('summary.nextNow')}
          </button>
        )}
        <button type="button" className="btn ghost" onClick={onFinish}>
          {t('summary.finish')}
        </button>
      </div>
    </section>
  )
}
