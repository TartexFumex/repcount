/** End-of-set summary: reps, duration, pace, depth and rejected attempts. */
import { useI18n } from '../i18n'
import { Bib } from './Bib'
import { displayAngle, EXERCISES, type ExerciseId } from '../lib/exercises'
import { formatDuration, type SetStats } from '../lib/setStats'

interface Props {
  exercise: ExerciseId
  setNumber: number
  stats: SetStats
  target: number
  restSeconds: number
  onRest: () => void
  onNextNow: () => void
  onFinish: () => void
}

export function SetSummary({ exercise, setNumber, stats, target, restSeconds, onRest, onNextNow, onFinish }: Props) {
  const { t, num } = useI18n()
  const signal = EXERCISES[exercise].signalLabel
  // One entry per shallow attempt (with its depth), then one per other reason.
  const details =
    exercise === 'jumpingjack'
      ? stats.rejectedDepths.length
        ? [`${t('summary.reason.jumpingjack')} × ${stats.rejectedDepths.length}`]
        : []
      : stats.rejectedDepths.map((deg) => t('summary.reason.depth', { deg: `${deg}°` }))
  if (stats.rejectedByReason.form) details.push(`${t('summary.reason.form')} × ${stats.rejectedByReason.form}`)
  if (stats.rejectedByReason.tooFast) details.push(`${t('summary.reason.tooFast')} × ${stats.rejectedByReason.tooFast}`)

  return (
    <section className="summary" aria-labelledby="summary-title">
      <Bib title={t('summary.title', { n: setNumber, exercise: t(`exercise.${exercise}`) })} titleId="summary-title">
        <p className="summary-count" data-len={String(stats.reps).length} data-testid="summary-reps">
          {stats.reps}
        </p>
        <p className="result">
          {stats.reps >= target ? <span className="stamp">{t('summary.targetReached')}</span> : t('summary.targetMissed', { n: target })}
        </p>
        <div className="tear" aria-hidden="true" />
        <dl className="stats">
          <div>
            <dt>{t('summary.duration')}</dt>
            <dd>{formatDuration(stats.durationMs)}</dd>
          </div>
          <div>
            <dt>{t('summary.perRep')}</dt>
            <dd>{Number.isFinite(stats.avgRepMs) ? `${num(stats.avgRepMs / 1000)} s` : '–'}</dd>
          </div>
          <div>
            <dt>{t(`summary.depth.${signal}`)}</dt>
            <dd>{Number.isFinite(stats.avgDepth) ? `${Math.round(displayAngle(exercise, stats.avgDepth))}°` : '–'}</dd>
          </div>
          <div>
            <dt>{t('summary.rejected')}</dt>
            <dd data-testid="summary-rejected">{stats.rejected}</dd>
          </div>
        </dl>
        {details.length > 0 && <p className="muted small">{t('summary.rejectedDetail', { details: details.join(', ') })}</p>}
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
