/** Home screen: pick an exercise, see today's totals and the last workout. */
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { ExerciseIcon } from '../components/Icons'
import { InstallBanner } from '../components/InstallBanner'
import { useInstallPrompt } from '../hooks/useInstallPrompt'
import { useSettings } from '../hooks/useSettings'
import { useI18n } from '../i18n'
import { listSets } from '../lib/db'
import { EXERCISE_IDS, type ExerciseId } from '../lib/exercises'
import { formatSets, lastWorkout, relativeDay, todayTotals } from '../lib/history'
import type { Route } from '../lib/router'

interface Props {
  offlineReady: boolean
  onNavigate: (route: Route) => void
  /** Injectable clock for tests. */
  now?: number
}

export function Home({ offlineReady, onNavigate, now: fixedNow }: Props) {
  // The clock is read once per mount; tests can pin it.
  const [now] = useState(() => fixedNow ?? Date.now())
  const { t, lang } = useI18n()
  const { settings, update } = useSettings()
  const sets = useLiveQuery(listSets, [], [])
  const totals = todayTotals(sets, now)
  const installPrompt = useInstallPrompt(now)

  const lastLabel = (exercise: ExerciseId) => {
    const last = lastWorkout(sets, exercise)
    if (!last) return t('home.never')
    const rel = relativeDay(last.date, now)
    const when = rel
      ? t(rel === 'today' ? 'when.today' : 'when.yesterday')
      : new Date(last.date).toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'short' })
    return t('home.last', { sets: formatSets(last.reps), when })
  }

  return (
    <main className="screen">
      <header className="screen-head">
        <h1>{t('home.title')}</h1>
        <span className={offlineReady ? 'pill' : 'pill pending'}>
          {offlineReady ? t('home.offlineReady') : t('home.offlinePending')}
        </span>
      </header>

      <InstallBanner {...installPrompt} />

      {!settings.guideSeen && (
        <div className="notice">
          <p>{t('home.firstVisit')}</p>
          <button
            type="button"
            className="btn small"
            onClick={() => {
              update({ guideSeen: true })
              onNavigate({ name: 'guide' })
            }}
          >
            {t('home.openGuide')}
          </button>
        </div>
      )}

      <ul className="cards">
        {EXERCISE_IDS.map((id) => (
          <li key={id}>
            <button
              type="button"
              className="card"
              aria-label={t('home.start', { exercise: t(`exercise.${id}`) })}
              onClick={() => onNavigate({ name: 'session', exercise: id })}
            >
              <span className="card-icon">
                <ExerciseIcon id={id} />
              </span>
              <span className="card-text">
                <b>{t(`exercise.${id}`)}</b>
                <small>{lastLabel(id)}</small>
              </span>
              <span className="card-count" data-testid={`today-${id}`}>
                {totals[id]}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  )
}
