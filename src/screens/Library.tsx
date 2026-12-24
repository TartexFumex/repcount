/** Exercise library: searchable list, and the page of one exercise with its demonstration. */
import { useState } from 'react'
import { Chips } from '../components/Chips'
import { MoveFigure } from '../components/MoveFigure'
import { ScreenHead } from '../components/ScreenHead'
import type { Navigation } from '../hooks/useRoute'
import { useI18n } from '../i18n'
import { cameraActivity, LIBRARY, LIBRARY_IDS, PARTS, type LibraryId, type Part } from '../lib/library'

/** Lower case without accents, so that "etirement" finds "Étirement". */
const normalise = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

interface ListProps {
  /** Opens the exercise. */
  onOpen: (id: LibraryId) => void
  /** Wording of the action for screen readers, the name of the exercise by default. */
  actionLabel?: (name: string) => string
}

/** Filterable list, also used to add an exercise to a workout. */
export function LibraryList({ onOpen, actionLabel }: ListProps) {
  const { t } = useI18n()
  const [part, setPart] = useState<Part | 'all'>('all')
  const [query, setQuery] = useState('')
  const search = normalise(query.trim())
  const found = LIBRARY_IDS.filter(
    (id) => (part === 'all' || LIBRARY[id].part === part) && normalise(t(`exercise.${id}`)).includes(search),
  )
  return (
    <>
      <input
        type="search"
        className="search"
        aria-label={t('library.search')}
        placeholder={t('library.search')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <Chips
        label={t('workouts.focus')}
        value={part}
        options={[{ value: 'all', label: t('library.all') }, ...PARTS.map((value) => ({ value, label: t(`focus.${value}`) }))]}
        onChange={setPart}
      />
      {found.length === 0 ? (
        <p className="empty">{t('library.none')}</p>
      ) : (
        <ul className="sheet steps" data-testid="library">
          {found.map((id) => {
            const { gear, unit } = LIBRARY[id]
            const name = t(`exercise.${id}`)
            return (
              <li key={id}>
                <button type="button" className="step-row" aria-label={actionLabel?.(name)} onClick={() => onOpen(id)}>
                  <MoveFigure id={id} />
                  <span>
                    <b>{name}</b>
                    <small>{t(`gear.${gear ?? 'none'}`)}</small>
                  </span>
                  {cameraActivity(id, unit) && <span className="tag">{t('library.camera')}</span>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

/** Address of a YouTube search: unlike a chosen video, it can never be a dead link. */
export function videoSearchUrl(query: string): string {
  return `https://www.youtube.com/results?${new URLSearchParams({ search_query: query })}`
}

function ExercisePage({ id, onBack }: { id: LibraryId; onBack: () => void }) {
  const { t } = useI18n()
  const { part, unit, gear, perLeg, switchSides } = LIBRARY[id]
  const name = t(`exercise.${id}`)
  return (
    <main className="screen">
      <ScreenHead title={name} onBack={onBack} />
      <div className="sheet demo" role="img" aria-label={t('library.demo', { exercise: name })}>
        <MoveFigure id={id} animated />
      </div>
      <ul className="sheet facts-list">
        <li>{[t(`focus.${part}`), perLeg && t('workout.perLeg'), switchSides && t('workout.switchSides')].filter(Boolean).join(', ')}</li>
        <li>{t(`gear.${gear ?? 'none'}`)}</li>
        <li>{t(cameraActivity(id, unit) ? (unit === 'reps' ? 'library.cameraReps' : 'library.cameraTime') : 'library.noCamera')}</li>
      </ul>
      <a className="btn ghost" target="_blank" rel="noopener noreferrer" href={videoSearchUrl(t('library.videoQuery', { exercise: name }))}>
        {t('library.video')}
      </a>
    </main>
  )
}

export function Library({ exercise, navigation: { navigate, back } }: { exercise?: LibraryId; navigation: Navigation }) {
  const { t } = useI18n()
  if (exercise) return <ExercisePage id={exercise} onBack={() => back({ name: 'library' })} />
  return (
    <main className="screen">
      <ScreenHead title={t('library.title')} onBack={() => back({ name: 'workouts' })} />
      <LibraryList onOpen={(id) => navigate({ name: 'library', exercise: id })} />
    </main>
  )
}
