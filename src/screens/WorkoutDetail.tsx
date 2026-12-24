/** One workout: what it contains, the camera switch, and the start button. */
import { MoveFigure } from '../components/MoveFigure'
import { ScreenHead } from '../components/ScreenHead'
import { useAmount } from '../hooks/useAmount'
import type { Navigation } from '../hooks/useRoute'
import { useSettings } from '../hooks/useSettings'
import { useWorkout } from '../hooks/useWorkout'
import { useI18n } from '../i18n'
import { formatHold } from '../lib/activities'
import { saveWorkout } from '../lib/db'
import { unlockAudio } from '../lib/feedback'
import { LIBRARY } from '../lib/library'
import { cameraFor, estimateMinutes, isPresetId, PRESETS } from '../lib/workouts'

export function WorkoutDetail({ id, navigation: { navigate, back } }: { id: string; navigation: Navigation }) {
  const { t, tn } = useI18n()
  const { update } = useSettings()
  const amount = useAmount()
  const workout = useWorkout(id)
  const goBack = () => back({ name: 'workouts' })

  if (!workout) {
    return (
      <main className="screen" aria-busy={workout === undefined}>
        <ScreenHead title={t('workouts.title')} onBack={goBack} />
        {workout === null && <p className="empty">{t('workout.missing')}</p>}
      </main>
    )
  }

  const { steps, rounds, roundRest, camera } = workout
  const isPreset = isPresetId(id)
  const level = PRESETS.find((p) => p.id === id)?.level
  const cameraUseful = steps.some((step) => cameraFor(step, true))
  const setCamera = (on: boolean) => {
    if (isPreset) update({ presetCamera: on })
    else void saveWorkout({ ...workout, camera: on }).catch((e: unknown) => console.error('Could not save the workout', e))
  }
  const facts = [
    t('workout.about', { n: estimateMinutes(workout) }),
    level && t(`level.${level}`),
    rounds > 1 && tn('workouts.rounds', rounds),
    rounds > 1 && roundRest > 0 && t('workout.roundRest', { time: formatHold(roundRest * 1000) }),
  ].filter(Boolean)

  return (
    <main className="screen has-action">
      <ScreenHead title={workout.name} onBack={goBack} />
      <p className="facts">{facts.join(' · ')}</p>
      <ol className="sheet steps">
        {steps.map((step, i) => {
          const { gear, perLeg } = LIBRARY[step.exercise]
          return (
            <li key={i}>
              <button type="button" className="step-row" onClick={() => navigate({ name: 'library', exercise: step.exercise })}>
                <MoveFigure id={step.exercise} />
                <span>
                  <b>{t(`exercise.${step.exercise}`)}</b>
                  <small>
                    {[
                      perLeg && step.unit === 'reps' && t('workout.perLeg'),
                      cameraFor(step, camera) ? t('workout.byCamera') : t(`gear.${gear ?? 'none'}`),
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </small>
                </span>
                <span className="list-value">{amount(step)}</span>
              </button>
              {i < steps.length - 1 && step.rest > 0 && (
                <p className="step-rest">{t('workout.restTime', { time: formatHold(step.rest * 1000) })}</p>
              )}
            </li>
          )
        })}
      </ol>
      <div className="set-row">
        <label htmlFor="workout-camera">
          {t('workout.camera')}
          <small>{cameraUseful ? t('workout.cameraHelp') : t('workout.cameraNone')}</small>
        </label>
        <input
          id="workout-camera"
          type="checkbox"
          role="switch"
          className="toggle"
          disabled={!cameraUseful}
          checked={camera && cameraUseful}
          onChange={(e) => setCamera(e.target.checked)}
        />
      </div>
      <button type="button" className="btn ghost" onClick={() => navigate({ name: 'workout-edit', id })}>
        {isPreset ? t('workout.copy') : t('workout.edit')}
      </button>
      <div className="action-bar">
        <button
          type="button"
          className="btn"
          onClick={() => {
            unlockAudio() // Audio must be enabled from a tap.
            navigate({ name: 'workout-run', id })
          }}
        >
          {t('workout.start')}
        </button>
      </div>
    </main>
  )
}
