/** History screen: weekly chart, records, past workouts, export / import. */
import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { ExerciseFigure } from '../components/ExerciseFigure'
import { TrashIcon } from '../components/Icons'
import { useI18n } from '../i18n'
import { buildExport, db, importSets, listSets, parseExport } from '../lib/db'
import { ACTIVITY_IDS, formatHold, isHold } from '../lib/activities'
import { formatSets, groupByDay, groupWorkouts, records, relativeDay, weekTotals } from '../lib/history'

export function History({ now: fixedNow }: { now?: number }) {
  // The clock is read once per mount; tests can pin it.
  const [now] = useState(() => fixedNow ?? Date.now())
  const { t, tn, lang } = useI18n()
  const sets = useLiveQuery(listSets, [], [])
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const week = weekTotals(sets, now)
  const weekTotal = week.reduce((sum, d) => sum + d.total, 0)
  const max = Math.max(1, ...week.map((d) => d.total))
  const best = records(sets)
  const days = groupByDay(groupWorkouts(sets))

  const dayLabel = (date: number) => {
    const rel = relativeDay(date, now)
    if (rel) return t(rel === 'today' ? 'when.today' : 'when.yesterday')
    return new Date(date).toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'short' })
  }

  const exportHistory = () => {
    const blob = new Blob([JSON.stringify(buildExport(sets), null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `repcount-${new Date(now).toLocaleDateString('sv')}.json` // sv = YYYY-MM-DD
    a.click()
    URL.revokeObjectURL(url)
  }

  const importHistory = async (file: File) => {
    try {
      const added = await importSets(parseExport(await file.text()))
      setMessage(tn('history.imported', added))
    } catch {
      setMessage(t('history.importError'))
    }
  }

  return (
    <main className="screen">
      <header className="screen-head">
        <h1>{t('history.title')}</h1>
      </header>
      <p className="week-total">
        <b data-testid="week-total">{weekTotal}</b> {tn('history.weekLabel', weekTotal)}
      </p>

      <div className="week" role="img" aria-label={tn('history.week', weekTotal)}>
        {week.map((d) => (
          <div key={d.day} className={d.isToday ? 'today' : undefined}>
            <span className="week-value">{d.total || ''}</span>
            <i style={{ height: `${(d.total / max) * 100}%` }} />
            <span>{new Date(d.day).toLocaleDateString(lang, { weekday: 'narrow' })}</span>
          </div>
        ))}
      </div>

      {sets.length === 0 ? (
        <p className="empty">{t('history.empty')}</p>
      ) : (
        <>
          <section className="sheet">
            <h2>{t('history.records')}</h2>
            <ul className="list" data-testid="records">
              {ACTIVITY_IDS.filter((id) => best[id] > 0).map((id) => (
                <li key={id}>
                  <ExerciseFigure id={id} />
                  <span>
                    <b>{t(`exercise.${id}`)}</b>
                    {!isHold(id) && <small>{t('history.inARow')}</small>}
                  </span>
                  <span className="list-value">{isHold(id) ? formatHold(best[id]) : best[id]}</span>
                </li>
              ))}
            </ul>
          </section>
          {days.map(({ day, groups }) => (
            <section className="sheet" key={day}>
              <h2 className="day">{dayLabel(day)}</h2>
              <ul className="list">
                {groups.map((g) => (
                  <li key={`${g.sessionId}-${g.exercise}`} className="deletable">
                    <ExerciseFigure id={g.exercise} />
                    <b>{t(`exercise.${g.exercise}`)}</b>
                    <span className="list-value">
                      {isHold(g.exercise) ? g.holdMs.map(formatHold).join(' + ') : formatSets(g.reps)}
                    </span>
                    <button
                      type="button"
                      className="delete"
                      aria-label={`${t('history.delete')} ${t(`exercise.${g.exercise}`)} ${dayLabel(g.date)}`}
                      onClick={() => void db.sets.bulkDelete(g.ids)}
                    >
                      <TrashIcon />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      <div className="row2">
        <button type="button" className="btn ghost" onClick={exportHistory} disabled={sets.length === 0}>
          {t('history.export')}
        </button>
        <button type="button" className="btn ghost" onClick={() => fileRef.current?.click()}>
          {t('history.import')}
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        data-testid="import-input"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void importHistory(file)
          e.target.value = ''
        }}
      />
      {message && (
        <p className="muted" role="status">
          {message}
        </p>
      )}
      <p className="muted small">{t('history.privacy')}</p>
    </main>
  )
}
