/**
 * Plays a workout step by step: demonstration, clock or reps to do, rests.
 * Steps followed by the camera are handed over to the camera screens, which
 * count or time them and save them like any other set.
 */
import { useEffect, useReducer, useRef, useState } from 'react'
import { Bib } from '../components/Bib'
import { CameraIcon, CloseIcon } from '../components/Icons'
import { MoveFigure } from '../components/MoveFigure'
import { Tally } from '../components/Tally'
import { useAmount } from '../hooks/useAmount'
import { useSettings } from '../hooks/useSettings'
import { useWorkout } from '../hooks/useWorkout'
import { useI18n } from '../i18n'
import { formatHold, isHold } from '../lib/activities'
import { db } from '../lib/db'
import { beep, keepScreenOn, speak, unlockAudio, vibrate } from '../lib/feedback'
import { LIBRARY } from '../lib/library'
import { loadPoseDetector } from '../lib/pose'
import { cameraFor, newId, type CameraStep, type Workout } from '../lib/workouts'
import { initialRun, runReducer } from '../lib/workoutRun'
import { HoldSession } from './HoldSession'
import { Session } from './Session'

interface Props {
  id: string
  onExit: () => void
  /** Injectable model loader (tests). */
  loadDetector?: typeof loadPoseDetector
}

export function WorkoutRun({ id, onExit, loadDetector }: Props) {
  const { t } = useI18n()
  const workout = useWorkout(id)
  if (workout) return <Run workout={workout} onExit={onExit} loadDetector={loadDetector} />
  if (workout === undefined) return <div className="session" aria-busy="true" />
  return (
    <main className="screen">
      <p className="empty">{t('workout.missing')}</p>
      <button type="button" className="btn" onClick={onExit}>
        {t('common.back')}
      </button>
    </main>
  )
}

function Run({ workout, onExit, loadDetector }: { workout: Workout } & Omit<Props, 'id'>) {
  const { t, tn, lang } = useI18n()
  const { settings } = useSettings()
  const amount = useAmount()
  const [run, dispatch] = useReducer(runReducer, { workout, countdown: settings.countdown }, initialRun)
  const [leaving, setLeaving] = useState(false)
  const [sessionId] = useState(newId)
  const [startedAt] = useState(() => Date.now())

  const { steps, index, phase, remaining, paused, camera, done } = run
  const step = steps[index]
  const { perLeg, switchSides } = LIBRARY[step.exercise]
  const nextStep = steps[index + 1]
  const activity = cameraFor(step, camera)
  const withCamera = phase === 'work' && activity !== null
  const stopped = paused || leaving

  // ---- Clock -------------------------------------------------------------------
  const ticking = !stopped && phase !== 'done'
  useEffect(() => {
    if (!ticking) return
    const timer = window.setInterval(() => dispatch({ type: 'tick' }), 1000)
    return () => window.clearInterval(timer)
    // A new step or phase gets a full first second.
  }, [ticking, index, phase])

  // ---- Beeps and voice -----------------------------------------------------------
  useEffect(() => {
    if (withCamera || phase === 'done' || remaining === 0) return
    if (remaining <= 3 && settings.beep) beep(660, 100)
  }, [withCamera, phase, remaining, settings.beep])

  const halfTime = phase === 'work' && step.unit === 'seconds' && switchSides && remaining === Math.floor(step.amount / 2)
  useEffect(() => {
    if (!halfTime) return
    if (settings.beep) beep(880, 300)
    if (settings.vibrate) vibrate([60, 60, 60])
    if (settings.voice) speak(t('speech.switchSides'), lang)
  }, [halfTime, settings.beep, settings.vibrate, settings.voice, t, lang])

  /** Announces the start of a phase. Read through a ref: a change of settings must not repeat it. */
  const announce = useRef(() => {})
  useEffect(() => {
    announce.current = () => {
      const say = (text: string) => settings.voice && speak(text, lang)
      const name = (s: typeof step) => `${t(`exercise.${s.exercise}`)}, ${amount(s)}`
      if (phase === 'ready' || (withCamera && index === 0)) say(name(step))
      else if (phase === 'rest' && nextStep) {
        if (settings.beep) beep(440, 250)
        say(t('speech.nextUp', { exercise: name(nextStep) }))
      } else if (phase === 'done') say(t('speech.workoutDone'))
      else if (!withCamera) {
        if (settings.beep) beep(990, 300)
        if (settings.vibrate) vibrate(40)
        say(t('speech.go'))
      }
    }
  })
  useEffect(() => announce.current(), [phase, index])

  useEffect(() => (settings.keepAwake ? keepScreenOn() : undefined), [settings.keepAwake])

  // ---- Log ------------------------------------------------------------------------
  // Written once, at the end or when the screen is left by any means (button,
  // phone's back gesture), as long as something was done.
  const logged = useRef(false)
  const writeLog = useRef(() => {})
  useEffect(() => {
    writeLog.current = () => {
      if (logged.current || done.length === 0) return
      logged.current = true
      const now = Date.now()
      void db.logs
        .add({ name: workout.name, date: now, durationMs: now - startedAt, planned: steps.length, done })
        .catch((e: unknown) => console.error('Could not save the workout log', e))
    }
  })
  useEffect(() => {
    if (phase === 'done') writeLog.current()
  }, [phase])
  useEffect(() => () => writeLog.current(), [])

  // ---- Rendering --------------------------------------------------------------------
  const where =
    workout.rounds > 1
      ? t('run.round', { n: step.round, total: workout.rounds })
      : t('run.step', { n: index + 1, total: steps.length })

  if (phase === 'done') {
    return (
      <div className="session">
        <div className="overlay solid">
          <section className="summary" aria-labelledby="run-title">
            <h1 id="run-title">{t('run.finished')}</h1>
            <Bib title={workout.name}>
              <p className="summary-count" data-len={String(done.length).length} data-testid="run-done">
                {done.length}
              </p>
              <p className="result">{tn('run.finishedBody', done.length, { total: steps.length })}</p>
            </Bib>
            <button type="button" className="btn" onClick={onExit}>
              {t('run.back')}
            </button>
          </section>
        </div>
      </div>
    )
  }

  if (leaving) {
    return (
      <div className="session">
        <div className="overlay solid center" role="alertdialog" aria-labelledby="quit-title" aria-describedby="quit-body">
          <h1 id="quit-title">{t('run.quitTitle')}</h1>
          <p id="quit-body">{t('run.quitBody')}</p>
          <button type="button" className="btn" onClick={() => setLeaving(false)}>
            {t('run.stay')}
          </button>
          <button type="button" className="btn ghost" onClick={onExit}>
            {t('run.quit')}
          </button>
        </div>
      </div>
    )
  }

  if (withCamera) {
    const cameraStep: CameraStep = {
      title: where,
      target: step.amount,
      sessionId,
      onDone: (achieved) => dispatch({ type: 'next', completed: achieved }),
      onWithoutCamera: () => dispatch({ type: 'camera', on: false }),
    }
    const common = { step: cameraStep, onExit: () => setLeaving(true), loadDetector }
    return isHold(activity) ? (
      <HoldSession key={index} hold={activity} {...common} />
    ) : (
      <Session key={index} exercise={activity} {...common} />
    )
  }

  const resting = phase === 'rest' && nextStep !== undefined
  const shown = resting ? nextStep : step
  const timed = phase !== 'work' || step.unit === 'seconds'
  const big = timed ? (phase === 'ready' ? String(remaining) : formatHold(remaining * 1000)) : String(step.amount)
  const instruction = () => {
    if (paused) return t('session.paused')
    if (resting) return t('run.next', { exercise: t(`exercise.${shown.exercise}`), amount: amount(shown) })
    if (phase === 'ready') return `${t('run.ready')} · ${amount(step)}`
    if (timed) return switchSides ? t('workout.switchSides') : t('run.hold')
    return `${perLeg ? `${t('workout.perLeg')} · ` : ''}${t('run.tapDone')}`
  }

  return (
    <div className="session run">
      <header className="session-bar">
        <button type="button" className="icon-btn" aria-label={t('run.quit')} onClick={() => setLeaving(true)}>
          <CloseIcon />
        </button>
        <div className="session-title">
          <b>{where}</b>
        </div>
        {cameraFor(step, true) && !resting && (
          <button
            type="button"
            className="icon-btn"
            aria-label={t('run.cameraOn')}
            onClick={() => dispatch({ type: 'camera', on: true })}
          >
            <CameraIcon off />
          </button>
        )}
      </header>

      <div className="stage" role="img" aria-label={t('library.demo', { exercise: t(`exercise.${shown.exercise}`) })}>
        <MoveFigure id={shown.exercise} animated paused={paused} />
      </div>

      <footer className="session-panel counting">
        <Bib title={resting ? t('workout.rest') : t(`exercise.${step.exercise}`)}>
          <div className="big-count" data-len={big.length} data-testid="run-count">
            {big}
          </div>
          <Tally value={resting ? index + 1 : index} target={steps.length} />
          <p className="run-instruction">{instruction()}</p>
        </Bib>
        <div className="row2">
          {resting ? (
            <button type="button" className="btn ghost" onClick={() => dispatch({ type: 'extend', seconds: 15 })}>
              {t('run.more')}
            </button>
          ) : (
            <button type="button" className="btn ghost" onClick={() => dispatch({ type: paused ? 'resume' : 'pause' })}>
              {t(paused ? 'session.resume' : 'session.pause')}
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => {
              unlockAudio()
              // Reps are declared done by this tap; a clock that is cut short is not.
              dispatch({ type: 'next', completed: !timed })
            }}
          >
            {t(resting ? 'run.skipRest' : timed ? 'run.skip' : 'run.done')}
          </button>
        </div>
      </footer>
    </div>
  )
}
