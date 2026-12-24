/** Creates a workout, edits one, or edits a copy of a ready-made one. */
import { useState } from 'react'
import { Chips } from '../components/Chips'
import { ArrowIcon, TrashIcon } from '../components/Icons'
import { MoveFigure } from '../components/MoveFigure'
import { ScreenHead } from '../components/ScreenHead'
import { Stepper } from '../components/Stepper'
import { useAmount } from '../hooks/useAmount'
import type { Navigation } from '../hooks/useRoute'
import { useWorkout } from '../hooks/useWorkout'
import { useI18n } from '../i18n'
import { db, saveWorkout } from '../lib/db'
import { LIBRARY, type LibraryId, type Unit } from '../lib/library'
import { NEW_WORKOUT } from '../lib/router'
import {
  cameraFor,
  defaultStep,
  estimateMinutes,
  isPresetId,
  MAX_NAME_LENGTH,
  newId,
  WORKOUT_LIMITS,
  type Workout,
  type WorkoutStep,
} from '../lib/workouts'
import { LibraryList } from './Library'

/** A step being edited; the key follows it when the steps are reordered. */
type DraftStep = WorkoutStep & { key: number }

/** Amount suggested when a step changes unit and the library has none for the new one. */
const FALLBACK: Record<Unit, number> = { reps: 10, seconds: 30 }

interface Props {
  id: string
  adding: boolean
  navigation: Navigation
}

export function WorkoutEditor({ id, adding, navigation }: Props) {
  const { t } = useI18n()
  const source = useWorkout(id)
  if (id === NEW_WORKOUT) return <EditorForm source={null} adding={adding} navigation={navigation} />
  if (source) return <EditorForm source={source} adding={adding} navigation={navigation} />
  return (
    <main className="screen" aria-busy={source === undefined}>
      <ScreenHead title={t('editor.title')} onBack={() => navigation.back({ name: 'workouts' })} />
      {source === null && <p className="empty">{t('workout.missing')}</p>}
    </main>
  )
}

function EditorForm({ source, adding, navigation }: { source: Workout | null; adding: boolean; navigation: Navigation }) {
  const { t } = useI18n()
  const amount = useAmount()
  /** The stored workout being edited; a new one or a copy of a preset has none. */
  const stored = source && !isPresetId(source.id) ? source : null

  const [name, setName] = useState(source?.name ?? t('editor.title'))
  const [rounds, setRounds] = useState(source?.rounds ?? 3)
  const [roundRest, setRoundRest] = useState(source?.roundRest ?? 60)
  const [camera, setCamera] = useState(source?.camera ?? false)
  const [steps, setSteps] = useState<DraftStep[]>(() => (source?.steps ?? []).map((s, key) => ({ ...s, key })))
  /** Key of the step whose controls are open. */
  const [open, setOpen] = useState<number | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [failed, setFailed] = useState(false)

  const route = { name: 'workout-edit', id: source?.id ?? NEW_WORKOUT } as const

  const change = (key: number, patch: Partial<WorkoutStep>) =>
    setSteps((list) => list.map((s) => (s.key === key ? { ...s, ...patch } : s)))
  const changeUnit = (step: DraftStep, unit: Unit) => {
    if (unit === step.unit) return
    const usual = LIBRARY[step.exercise]
    change(step.key, { unit, amount: usual.unit === unit ? usual.amount : FALLBACK[unit] })
  }
  const move = (index: number, by: 1 | -1) =>
    setSteps((list) => {
      const next = [...list]
      ;[next[index], next[index + by]] = [next[index + by]!, next[index]!]
      return next
    })
  const add = (exercise: LibraryId) => {
    const key = Math.max(-1, ...steps.map((s) => s.key)) + 1
    setSteps([...steps, { ...defaultStep(exercise), key }])
    setOpen(key)
    navigation.back(route)
  }

  const save = async () => {
    const workout: Workout = {
      id: stored?.id ?? newId(),
      name: name.trim() || t('editor.title'),
      rounds,
      roundRest,
      camera,
      steps: steps.map(({ key: _key, ...step }) => step),
      createdAt: stored?.createdAt ?? Date.now(),
    }
    try {
      await saveWorkout(workout)
    } catch (e) {
      console.error('Could not save the workout', e)
      setFailed(true)
      return
    }
    // The editor was opened from the page of a stored workout: go back to it.
    if (stored) navigation.back({ name: 'workout', id: workout.id })
    else navigation.replace({ name: 'workout', id: workout.id })
  }
  const remove = async () => {
    if (!confirming) {
      setConfirming(true)
      return
    }
    await db.workouts.delete(stored!.id)
    navigation.replace({ name: 'workouts' })
  }

  if (adding) {
    return (
      <main className="screen">
        <ScreenHead title={t('editor.add')} onBack={() => navigation.back(route)} />
        <LibraryList onOpen={add} actionLabel={(exercise) => t('editor.addThis', { exercise })} />
      </main>
    )
  }

  return (
    <main className="screen has-action">
      <ScreenHead title={t('editor.title')} onBack={() => navigation.back({ name: 'workouts' })} />
      <div className="sheet form">
        <label className="field">
          {t('editor.name')}
          <input type="text" maxLength={MAX_NAME_LENGTH} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <Stepper label={t('editor.rounds')} value={rounds} range={WORKOUT_LIMITS.rounds} onChange={setRounds} />
        {rounds > 1 && (
          <Stepper label={t('editor.roundRest')} value={roundRest} range={WORKOUT_LIMITS.rest} step={15} onChange={setRoundRest} />
        )}
        <div className="row-between">
          <label htmlFor="editor-camera">
            <b>{t('workout.camera')}</b>
            <small>{t('workout.cameraHelp')}</small>
          </label>
          <input
            id="editor-camera"
            type="checkbox"
            role="switch"
            className="toggle"
            checked={camera}
            onChange={(e) => setCamera(e.target.checked)}
          />
        </div>
      </div>

      <h2 className="section-title">{t('editor.steps')}</h2>
      {steps.length === 0 ? (
        <p className="empty">{t('editor.empty')}</p>
      ) : (
        <ol className="sheet steps" data-testid="editor-steps">
          {steps.map((step, i) => {
            const isOpen = step.key === open
            const isLast = i === steps.length - 1
            return (
              <li key={step.key}>
                <button type="button" className="step-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : step.key)}>
                  <MoveFigure id={step.exercise} animated={isOpen} />
                  <span>
                    <b>{t(`exercise.${step.exercise}`)}</b>
                    {cameraFor(step, camera) && <small>{t('workout.byCamera')}</small>}
                  </span>
                  <span className="list-value">{amount(step)}</span>
                </button>
                {isOpen && (
                  <div className="step-form">
                    <Chips
                      label={t('editor.unit')}
                      value={step.unit}
                      options={(['reps', 'seconds'] as const).map((value) => ({ value, label: t(`editor.${value}`) }))}
                      onChange={(unit) => changeUnit(step, unit)}
                    />
                    <Stepper
                      label={t(`editor.amount.${step.unit}`)}
                      value={step.amount}
                      range={WORKOUT_LIMITS[step.unit]}
                      step={step.unit === 'reps' ? 1 : 5}
                      onChange={(value) => change(step.key, { amount: value })}
                    />
                    {!isLast && (
                      <Stepper
                        label={t('editor.rest')}
                        value={step.rest}
                        range={WORKOUT_LIMITS.rest}
                        step={5}
                        onChange={(rest) => change(step.key, { rest })}
                      />
                    )}
                    <div className="step-actions">
                      <button type="button" className="icon-btn" aria-label={t('editor.up')} disabled={i === 0} onClick={() => move(i, -1)}>
                        <ArrowIcon up />
                      </button>
                      <button type="button" className="icon-btn" aria-label={t('editor.down')} disabled={isLast} onClick={() => move(i, 1)}>
                        <ArrowIcon />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={t('editor.remove')}
                        onClick={() => setSteps(steps.filter((s) => s.key !== step.key))}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </div>
                )}
                {!isLast && step.rest > 0 && <p className="step-rest">{t('workout.restTime', { time: amount({ unit: 'seconds', amount: step.rest }) })}</p>}
              </li>
            )
          })}
        </ol>
      )}
      <button type="button" className="btn ghost" onClick={() => navigation.navigate({ ...route, adding: true })}>
        {t('editor.add')}
      </button>
      {stored && (
        <button type="button" className="btn ghost" onClick={() => void remove()}>
          {confirming ? t('editor.confirmDelete') : t('editor.delete')}
        </button>
      )}
      {failed && (
        <p className="notice" role="alert">
          {t('editor.saveError')}
        </p>
      )}
      <div className="action-bar">
        <button type="button" className="btn" disabled={steps.length === 0} onClick={() => void save()}>
          {t('editor.save')}
          {steps.length > 0 && ` · ${t('workout.about', { n: estimateMinutes({ steps, rounds, roundRest }) })}`}
        </button>
      </div>
    </main>
  )
}
