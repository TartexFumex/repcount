/**
 * Workout screen: camera + skeleton overlay, setup checks, countdown,
 * live counting, end-of-set summary and rest timer.
 *
 * The heavy lifting happens outside React: the frame loop (useFrameLoop)
 * talks to the pose detector and the SetEngine directly, and React state is
 * only refreshed about 10 times per second for the HUD, so the UI stays
 * smooth even on mid-range phones.
 */
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { CloseIcon, SwitchCameraIcon } from '../components/Icons'
import { Bib } from '../components/Bib'
import { SetSummary } from '../components/SetSummary'
import { Tally } from '../components/Tally'
import { useCamera } from '../hooks/useCamera'
import { useFrameLoop, type FrameHandler } from '../hooks/useFrameLoop'
import { usePoseDetector } from '../hooks/usePoseDetector'
import { useSettings } from '../hooks/useSettings'
import { useI18n } from '../i18n'
import { addSet } from '../lib/db'
import { displayAngle, EXERCISES, type ExerciseId, type FramingCheck } from '../lib/exercises'
import { beep, keepScreenOn, speak, unlockAudio, vibrate } from '../lib/feedback'
import { IdleWatch } from '../lib/idleWatch'
import { loadPoseDetector } from '../lib/pose'
import type { CounterPhase, RepEvent } from '../lib/repCounter'
import { activeDuration, initialSession, sessionReducer } from '../lib/sessionFlow'
import { SetEngine } from '../lib/setEngine'
import { computeSetStats, formatDuration } from '../lib/setStats'
import { AUTO_START_MS, newId, type CameraStep } from '../lib/workouts'

interface Props {
  exercise: ExerciseId
  onExit: () => void
  /** Set when the screen plays one step of a custom workout. */
  step?: CameraStep
  /** Injectable model loader (tests). */
  loadDetector?: typeof loadPoseDetector
}

/** What the overlay shows, refreshed ~10 times per second. */
interface Hud {
  reps: number
  value: number
  phase: CounterPhase
  framing: FramingCheck
  person: boolean
  fps: number
  lowLight: boolean
  /** Seconds before the set ends by itself, null when that is not near. */
  endsIn: number | null
}

const EMPTY_HUD: Hud = {
  reps: 0,
  value: Number.NaN,
  phase: 'rest',
  framing: { ok: false, missing: [] },
  person: false,
  fps: 0,
  lowLight: false,
  endsIn: null,
}

export function Session({ exercise, onExit, step, loadDetector = loadPoseDetector }: Props) {
  const { t, lang } = useI18n()
  const { settings } = useSettings()
  const definition = EXERCISES[exercise]
  const target = step?.target ?? settings.target
  const isStep = step !== undefined

  const [facing, setFacing] = useState(settings.facingMode)
  const camera = useCamera(facing)
  const pose = usePoseDetector(settings.model, loadDetector)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const [engine] = useState(() => new SetEngine(exercise, settings.strictness))
  const [idleWatch] = useState(() => new IdleWatch())
  const [sessionId] = useState(() => step?.sessionId ?? newId())
  const [session, dispatch] = useReducer(sessionReducer, settings.countdown, initialSession)
  const [hud, setHud] = useState<Hud>(EMPTY_HUD)

  // The frame loop reads the latest phase and callbacks through refs, so it
  // never has to be torn down and restarted when they change.
  const phaseRef = useRef(session.phase)
  useEffect(() => {
    phaseRef.current = session.phase
  }, [session.phase])

  useEffect(() => engine.setStrictness(settings.strictness), [engine, settings.strictness])

  // ---- Feedback when an attempt finishes -----------------------------------
  const onEvent = useCallback(
    (event: RepEvent) => {
      if (!event.counted) {
        if (settings.beep) beep(330, 220)
        if (settings.vibrate) vibrate([30, 60, 30])
        if (settings.voice && event.reason) {
          speak(t(event.reason === 'depth' ? `speech.reject.${exercise}` : `speech.reject.${event.reason}`), lang)
        }
        return
      }
      if (settings.beep) beep(880, 120)
      if (settings.vibrate) vibrate(40)
      if (settings.voice) {
        const reached = event.count === target
        speak(reached ? `${event.count}. ${t('speech.target')}` : String(event.count), lang)
      }
    },
    [settings.beep, settings.vibrate, settings.voice, target, exercise, t, lang],
  )
  const onEventRef = useRef(onEvent)
  useEffect(() => {
    onEventRef.current = onEvent
  }, [onEvent])

  // ---- Frame loop: detect, measure, count, draw -----------------------------
  // The HUD state is only refreshed ~10 times per second to keep React light.
  const lastHud = useRef(0)
  const autoFinish = useRef((_endedAt: number) => {})
  const onFrame = useCallback<FrameHandler>(
    (landmarks, now, aspect, stats) => {
      const counting = phaseRef.current === 'active'
      const result = engine.process(landmarks, now, aspect, counting)
      if (result.event) onEventRef.current(result.event)
      if (result.event?.counted) idleWatch.activity(now)
      const idle = idleWatch.check(now, counting ? settings.autoFinish : 0)
      if (idle.warn && settings.beep) beep(550, 80)
      if (idle.endedAt !== null) autoFinish.current(idle.endedAt)
      else if (isStep && result.event?.counted && result.reps >= target) autoFinish.current(now)
      if (result.event || now - lastHud.current >= 100) {
        lastHud.current = now
        setHud({
          reps: result.reps,
          value: result.smoothedValue,
          phase: result.phase,
          framing: result.framing,
          person: result.personDetected,
          fps: stats.fps,
          lowLight: stats.lowLight,
          endsIn: idle.secondsLeft,
        })
      }
    },
    [engine, idleWatch, isStep, target, settings.autoFinish, settings.beep],
  )
  useFrameLoop({
    videoRef: camera.videoRef,
    canvasRef,
    ready: camera.status === 'ready',
    detector: pose.detector,
    onFrame,
  })

  // ---- One-second ticker for the countdown and the rest ---------------------
  const ticking = session.phase === 'countdown' || session.phase === 'rest'
  useEffect(() => {
    if (!ticking) return
    const id = window.setInterval(() => dispatch({ type: 'tick', now: performance.now() }), 1000)
    return () => window.clearInterval(id)
  }, [ticking])

  // Beeps on the last three seconds of the countdown, then "Go".
  useEffect(() => {
    if (session.phase === 'countdown' && session.remaining <= 3 && settings.beep) beep(660, 100)
  }, [session.phase, session.remaining, settings.beep])
  // `setStartedAt` only changes when a set actually starts counting.
  const goFeedback = useRef(() => {})
  useEffect(() => {
    goFeedback.current = () => {
      if (settings.beep) beep(990, 300)
      if (settings.voice) speak(t('speech.go'), lang)
    }
  }, [settings.beep, settings.voice, t, lang])
  useEffect(() => {
    if (session.setStartedAt > 0) goFeedback.current()
  }, [session.setStartedAt])

  // ---- Keep the screen on during the whole workout --------------------------
  useEffect(() => (settings.keepAwake ? keepScreenOn() : undefined), [settings.keepAwake])

  // ---- Actions ---------------------------------------------------------------
  const start = () => {
    unlockAudio() // Audio must be enabled from a tap.
    engine.reset()
    idleWatch.reset()
    dispatch({ type: 'ready', now: performance.now() })
  }

  /**
   * Ends the set. When it ends by itself, `endedAt` is the time of the last
   * counted rep: what came after (standing up, walking) is not part of it.
   */
  const finishSet = (endedAt?: number) => {
    // A tap and the automatic end may come together: save the set only once.
    if (phaseRef.current !== 'active' && phaseRef.current !== 'paused') return
    phaseRef.current = 'summary'
    const events = endedAt === undefined ? engine.events : engine.events.filter((e) => e.t <= endedAt)
    const stats = computeSetStats(events, activeDuration(session, endedAt ?? performance.now()))
    dispatch({ type: 'finish', stats })
    if (stats.reps > 0 || stats.rejected > 0) {
      void addSet({
        sessionId,
        exercise,
        date: Date.now(),
        reps: stats.reps,
        rejected: stats.rejected,
        durationMs: stats.durationMs,
        avgDepth: Number.isFinite(stats.avgDepth) ? Math.round(stats.avgDepth) : null,
      }).catch((e: unknown) => console.error('Could not save the set', e))
    }
    step?.onDone(stats.reps > 0)
  }

  useEffect(() => {
    autoFinish.current = (endedAt) => {
      finishSet(endedAt)
      if (settings.voice) speak(t('speech.setDone'), lang)
    }
  })

  // Step of a workout: the phone is out of reach, so no tap is needed to start.
  const startRef = useRef(() => {})
  useEffect(() => {
    startRef.current = start
  })
  const autoStart = !!step && session.phase === 'setup' && pose.status === 'ready' && hud.framing.ok
  useEffect(() => {
    if (!autoStart) return
    const id = window.setTimeout(() => startRef.current(), AUTO_START_MS)
    return () => window.clearTimeout(id)
  }, [autoStart])

  const resume = () => {
    const now = performance.now()
    idleWatch.resume(now)
    dispatch({ type: 'resume', now })
  }

  const nextSet = (withRest: boolean) => {
    engine.reset()
    idleWatch.reset()
    setHud((h) => ({ ...h, reps: 0, endsIn: null }))
    const now = performance.now()
    dispatch(withRest ? { type: 'rest', seconds: settings.rest, now } : { type: 'nextNow', now })
  }

  const title = step?.title ?? t('session.setNumber', { n: session.setNumber })

  // ---- Rendering -------------------------------------------------------------
  const mirror = facing === 'user' ? 'mirror' : undefined
  const loading = camera.status === 'starting' || (camera.status === 'ready' && pose.status === 'loading')
  const counting = session.phase === 'active' || session.phase === 'paused'
  const valueLabel = Number.isFinite(hud.value)
    ? t(`session.signal.${definition.signalLabel}`, { deg: Math.round(displayAngle(exercise, hud.value)) })
    : ''
  const missing = hud.framing.missing.map((p) => t(`part.${p}`)).join(', ')

  // The title band of the bib replaces the camera bar's title once the set runs.
  const framing = session.phase === 'setup' || session.phase === 'countdown'

  return (
    <div className="session">
      {session.phase !== 'summary' && (
        <header className="session-bar">
          <button type="button" className="icon-btn" aria-label={t('common.back')} onClick={onExit}>
            <CloseIcon />
          </button>
          {framing && (
            <div className="session-title">
              <b>{t(`exercise.${exercise}`)}</b>
              <span>
                {title} · {t(definition.view === 'side' ? 'view.side' : 'view.front')}
              </span>
            </div>
          )}
          {session.phase !== 'rest' && (
            <button
              type="button"
              className="icon-btn"
              aria-label={t('session.switchCamera')}
              onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
            >
              <SwitchCameraIcon />
            </button>
          )}
        </header>
      )}

      <div className="stage">
        <video ref={camera.videoRef} className={mirror} playsInline muted />
        <canvas ref={canvasRef} className={mirror} aria-hidden="true" />

        {loading && (
          <div className="overlay center" role="status">
            <span className="spinner" aria-hidden="true" />
            <p>{camera.status === 'starting' ? t('session.startingCamera') : t('session.loadingModel')}</p>
          </div>
        )}
        {camera.status === 'error' && camera.error && (
          <div className="overlay center" role="alert">
            <p>{t(`error.${camera.error}`)}</p>
            <button type="button" className="btn" onClick={camera.retry}>
              {t('common.retry')}
            </button>
            {step && (
              <button type="button" className="btn ghost" onClick={step.onWithoutCamera}>
                {t('run.cameraOff')}
              </button>
            )}
          </div>
        )}
        {camera.status === 'ready' && pose.status === 'error' && (
          <div className="overlay center" role="alert">
            <p>{t('error.model')}</p>
            <button type="button" className="btn" onClick={pose.retry}>
              {t('common.retry')}
            </button>
            {step && (
              <button type="button" className="btn ghost" onClick={step.onWithoutCamera}>
                {t('run.cameraOff')}
              </button>
            )}
          </div>
        )}

        {counting && <p className="fps">{t('session.fps', { fps: hud.fps })}</p>}
        {session.phase === 'active' && hud.endsIn !== null && (
          <p className="ending" role="status">
            {t('session.autoFinish', { n: hud.endsIn })}
          </p>
        )}
        {session.phase === 'paused' && <div className="overlay center dim">{t('session.paused')}</div>}
        {session.phase === 'countdown' && (
          <div className="overlay center dim">
            <p>{t('session.countdown')}</p>
            <p className="countdown" data-testid="countdown">
              {session.remaining}
            </p>
          </div>
        )}
        {session.phase === 'rest' && (
          <div className="overlay center solid">
            <p>{t('rest.title')}</p>
            <p className="countdown">{formatDuration(session.remaining * 1000)}</p>
            <p className="muted">{t('rest.next', { n: session.setNumber })}</p>
            <button type="button" className="btn ghost" onClick={() => dispatch({ type: 'skipRest', now: performance.now() })}>
              {t('rest.skip')}
            </button>
          </div>
        )}
        {session.phase === 'summary' && session.lastStats && !step && (
          <div className="overlay solid">
            <SetSummary
              exercise={exercise}
              setNumber={session.setNumber}
              stats={session.lastStats}
              target={target}
              restSeconds={settings.rest}
              onRest={() => nextSet(true)}
              onNextNow={() => nextSet(false)}
              onFinish={onExit}
            />
          </div>
        )}
      </div>

      {session.phase === 'setup' && (
        <footer className="session-panel">
          <p className="muted small">{t(`session.hint.${exercise}`)}</p>
          <ul className="checks">
            <li className={hud.person ? 'ok' : 'warn'}>{hud.person ? t('session.check.person') : t('session.check.noPerson')}</li>
            <li className={hud.framing.ok ? 'ok' : 'warn'}>
              {hud.framing.ok || !hud.person ? t('session.check.parts') : t('session.check.missing', { parts: missing })}
            </li>
            <li className={hud.lowLight ? 'warn' : 'ok'}>{hud.lowLight ? t('session.check.lowLight') : t('session.check.light')}</li>
          </ul>
          {step && <p className="muted small">{t('run.autoStart')}</p>}
          <button type="button" className="btn" disabled={loading || camera.status === 'error'} onClick={start}>
            {hud.framing.ok
              ? t('session.ready', { n: settings.countdown })
              : t('session.startAnyway', { n: settings.countdown })}
          </button>
        </footer>
      )}
      {session.phase === 'countdown' && (
        <footer className="session-panel">
          <button type="button" className="btn ghost" onClick={() => dispatch({ type: 'cancel' })}>
            {t('common.cancel')}
          </button>
        </footer>
      )}
      {counting && (
        <footer className="session-panel counting">
          <Bib title={step ? `${title} · ${t(`exercise.${exercise}`)}` : t('summary.title', { n: session.setNumber, exercise: t(`exercise.${exercise}`) })}>
            <div className="big-count" data-len={String(hud.reps).length} aria-live="polite" data-testid="rep-count">
              {hud.reps}
            </div>
            <Tally value={hud.reps} target={target} />
            <div className="row-between">
              <span className="signal">
                <b>{hud.phase === 'rest' ? t('session.phase.rest') : t('session.phase.down')}</b>
                <span>{valueLabel}</span>
              </span>
              <span>{t('session.target', { n: target })}</span>
            </div>
          </Bib>
          <div className="row2">
            {session.phase === 'active' ? (
              <button type="button" className="btn ghost" onClick={() => dispatch({ type: 'pause', now: performance.now() })}>
                {t('session.pause')}
              </button>
            ) : (
              <button type="button" className="btn ghost" onClick={resume}>
                {t('session.resume')}
              </button>
            )}
            <button type="button" className="btn" onClick={() => finishSet()}>
              {t('session.finishSet')}
            </button>
          </div>
        </footer>
      )}
    </div>
  )
}
