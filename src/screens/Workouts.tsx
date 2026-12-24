/** Workouts tab: the user's own workouts and the ready-made ones. */
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Chips } from '../components/Chips'
import { MoveFigure } from '../components/MoveFigure'
import type { Navigation } from '../hooks/useRoute'
import { presetName } from '../hooks/useWorkout'
import { useI18n } from '../i18n'
import { listWorkouts } from '../lib/db'
import { LIBRARY_IDS } from '../lib/library'
import { NEW_WORKOUT } from '../lib/router'
import { estimateMinutes, findPresets, FOCUSES, LEVELS, presetToWorkout, type Focus, type Level, type Workout } from '../lib/workouts'

/** The filters are remembered while the app stays open. */
let lastFilters: { level: Level; focus: Focus } = { level: 'beginner', focus: 'upper' }

export function Workouts({ navigation: { navigate } }: { navigation: Navigation }) {
  const { t, tn } = useI18n()
  const mine = useLiveQuery(() => listWorkouts(), [])
  const [filters, setFilters] = useState(lastFilters)
  const choose = (patch: Partial<typeof lastFilters>) => {
    lastFilters = { ...filters, ...patch }
    setFilters(lastFilters)
  }

  const card = (w: Workout) => (
    <li key={w.id}>
      <button type="button" className="bib workout-card" onClick={() => navigate({ name: 'workout', id: w.id })}>
        <span className="bib-band">{w.name}</span>
        <span className="workout-card-main">
          <span>
            <span className="mini-count">{t('workouts.minutes', { n: estimateMinutes(w) })}</span>
            <span className="small">
              {[w.rounds > 1 && tn('workouts.rounds', w.rounds), tn('workouts.steps', w.steps.length), w.camera && t('workouts.withCamera')]
                .filter(Boolean)
                .join(', ')}
            </span>
          </span>
          {w.steps.slice(0, 3).map((step, i) => (
            <MoveFigure key={i} id={step.exercise} />
          ))}
        </span>
      </button>
    </li>
  )

  return (
    <main className="screen">
      <header className="screen-head">
        <h1>{t('workouts.title')}</h1>
      </header>

      <h2 className="section-title">{t('workouts.mine')}</h2>
      {mine?.length === 0 && <p className="empty">{t('workouts.empty')}</p>}
      {mine && mine.length > 0 && (
        <ul className="cards workout-cards" data-testid="my-workouts">
          {mine.map(card)}
        </ul>
      )}
      <button type="button" className="btn" onClick={() => navigate({ name: 'workout-edit', id: NEW_WORKOUT })}>
        {t('workouts.create')}
      </button>

      <h2 className="section-title">{t('workouts.presets')}</h2>
      <Chips
        label={t('workouts.level')}
        value={filters.level}
        options={LEVELS.map((value) => ({ value, label: t(`level.${value}`) }))}
        onChange={(level) => choose({ level })}
      />
      <Chips
        label={t('workouts.focus')}
        value={filters.focus}
        options={FOCUSES.map((value) => ({ value, label: t(`focus.${value}`) }))}
        onChange={(focus) => choose({ focus })}
      />
      <ul className="cards workout-cards" data-testid="presets">
        {findPresets(filters.focus, filters.level).map((p) => card(presetToWorkout(p, t(presetName(p)))))}
      </ul>

      <button type="button" className="btn ghost" onClick={() => navigate({ name: 'library' })}>
        {tn('workouts.library', LIBRARY_IDS.length)}
      </button>
    </main>
  )
}
