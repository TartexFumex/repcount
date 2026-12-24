/** Home screen: pick an exercise, see today's totals and the last workout. */
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { ExerciseFigure } from '../components/ExerciseFigure'
import { InstallBanner } from '../components/InstallBanner'
import { useInstallPrompt } from '../hooks/useInstallPrompt'
import { useSettings } from '../hooks/useSettings'
import { useI18n } from '../i18n'
import { listSets } from '../lib/db'
import { formatHold, HOLD_IDS, isHold, type ActivityId } from '../lib/activities'
import { EXERCISE_IDS } from '../lib/exercises'
import { formatSets, lastActivity, lastWorkout, relativeDay, todayTotals } from '../lib/history'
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

  /** "Last time: 3 × 20, yesterday" or, for holds, "Best: 25 s, yesterday". */
  const lastLabel = (activity: ActivityId, hold = false) => {
    const last = lastWorkout(sets, activity)
    if (!last) return t('home.never')
    const rel = relativeDay(last.date, now)
    const when = rel
      ? t(rel === 'today' ? 'when.today' : 'when.yesterday')
      : new Date(last.date).toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'short' })
    if (hold) return t('home.lastHold', { time: formatHold(Math.max(0, ...last.holdMs)), when })
    return t('home.last', { sets: formatSets(last.reps), when })
  }

  const value = (id: ActivityId) => {
    if (!isHold(id)) return String(totals[id])
    return totals[id] > 0 ? formatHold(totals[id]) : '–'
  }

  // The last activity done is the one most likely to be started again: it gets the big bib.
  const hero = lastActivity(sets) ?? EXERCISE_IDS[0]

  /** Small bib: counted exercises show today's reps, holds today's best time. */
  const mini = (id: ActivityId) => (
    <li key={id}>
      <button
        type="button"
        className="mini"
        aria-label={t('home.start', { exercise: t(`exercise.${id}`) })}
        onClick={() => onNavigate({ name: 'session', exercise: id })}
      >
        <ExerciseFigure id={id} />
        <span className="mini-count" data-testid={`today-${id}`}>
          {value(id)}
        </span>
        <span className="mini-name">{t(`exercise.${id}`)}</span>
      </button>
    </li>
  )
  const exercises = EXERCISE_IDS.filter((id) => id !== hero)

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

      <button
        type="button"
        className="bib hero"
        aria-label={t('home.start', { exercise: t(`exercise.${hero}`) })}
        onClick={() => onNavigate({ name: 'session', exercise: hero })}
      >
        <span className="bib-band">{t(`exercise.${hero}`)}</span>
        <span className="hero-main">
          <span className="hero-count" data-len={value(hero).length} data-testid={`today-${hero}`}>
            {value(hero)}
          </span>
          <ExerciseFigure id={hero} />
        </span>
        <span className="hero-last">{lastLabel(hero, isHold(hero))}</span>
        <span className="btn">{t('home.go')}</span>
      </button>

      <ul className={exercises.length === 3 ? 'minis' : 'minis even'}>{exercises.map(mini)}</ul>

      <h2 className="section-title">{t('home.holdsTitle')}</h2>
      <ul className="minis scroll" data-testid="hold-cards">
        {HOLD_IDS.filter((id) => id !== hero).map(mini)}
      </ul>
    </main>
  )
}
