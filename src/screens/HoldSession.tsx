/**
 * Workout screen for street workout holds: same flow as the repetition
 * screen (setup, countdown, set, summary, rest) but a clock replaces the rep
 * counter. The clock only runs while every criterion of the hold is met, and
 * the criteria are listed live so the user knows what to correct.
 */
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { Bib } from '../components/Bib'
import { HoldSummary, type HoldSetStats } from '../components/HoldSummary'
import { CloseIcon, SwitchCameraIcon } from '../components/Icons'
import { useCamera } from '../hooks/useCamera'
import { useFrameLoop, type FrameHandler } from '../hooks/useFrameLoop'
import { usePoseDetector } from '../hooks/usePoseDetector'
import { useSettings } from '../hooks/useSettings'
import { useI18n } from '../i18n'
import { formatHold } from '../lib/activities'
import { addSet } from '../lib/db'
import type { FramingCheck } from '../lib/exercises'
import { beep, keepScreenOn, speak, unlockAudio, vibrate } from '../lib/feedback'
import { HoldEngine } from '../lib/holdEngine'
import { HOLDS } from '../lib/holds/definitions'
import type { Criterion, HoldId } from '../lib/holds/types'
import type { HoldEvent } from '../lib/holdTimer'
import { IdleWatch } from '../lib/idleWatch'
import { loadPoseDetector } from '../lib/pose'
import { activeDuration, initialSession, sessionReducer } from '../lib/sessionFlow'
import { computeSetStats, formatDuration } from '../lib/setStats'
import { AUTO_START_MS, newId, type CameraStep } from '../lib/workouts'

interface Props {
  hold: HoldId
  onExit: () => void
  /** Set when the screen plays one step of a custom workout. */
  step?: CameraStep
  /** Injectable model loader (tests). */
  loadDetector?: typeof loadPoseDetector
}

interface Hud {
  holding: boolean
  currentMs: number
  bestMs: number
  criteria: Criterion[]
  framing: FramingCheck
  person: boolean
  fps: number
  lowLight: boolean
  /** Seconds before the set ends by itself, null when that is not near. */
  endsIn: number | null
}

const EMPTY_HUD: Hud = {
  holding: false,
  currentMs: 0,
  bestMs: 0,
  criteria: [],
  framing: { ok: false, missing: [] },
  person: false,
  fps: 0,
  lowLight: false,
  endsIn: null,
}

/** The voice announces the time held every ANNOUNCE_EVERY seconds. */
const ANNOUNCE_EVERY = 5

export function HoldSession({ hold, onExit, step, loadDetector = loadPoseDetector }: Props) {
  const { t, lang } = useI18n()
  const { settings } = useSettings()
  const definition = HOLDS[hold]
  /** Seconds to hold. */
  const target = step?.target ?? settings.holdTarget
  const isStep = step !== undefined

  const [facing, setFacing] = useState(settings.facingMode)
  const camera = useCamera(facing)
  const pose = usePoseDetector(settings.model, loadDetector)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const [engine] = useState(() => new HoldEngine(hold, settings.strictness))
  const [idleWatch] = useState(() => new IdleWatch())
  const [sessionId] = useState(() => step?.sessionId ?? newId())
  const [session, dispatch] = useReducer(sessionReducer, settings.countdown, initialSession)
  const [hud, setHud] = useState<Hud>(EMPTY_HUD)
  const [stats, setStats] = useState<HoldSetStats | null>(null)

  const phaseRef = useRef(session.phase)
  useEffect(() => {
    phaseRef.current = session.phase
  }, [session.phase])
  useEffect(() => engine.setStrictness(settings.strictness), [engine, settings.strictness])

  // ---- Audio feedback, read through a ref by the frame loop -----------------
  const announced = useRef(0)
  const feedback = useRef({
    start: () => {},
    tick: (_seconds: number) => {},
    end: (_event: HoldEvent) => {},
  })
  useEffect(() => {
    feedback.current = {
      start: () => {
        announced.current = 0
        if (settings.beep) beep(990, 150)
        if (settings.vibrate) vibrate(40)
      },
      tick: (seconds) => {
        if (!settings.voice) return
        speak(seconds === target ? `${seconds}. ${t('speech.target')}` : String(seconds), lang)
      },
      end: (event) => {
        if (settings.beep) beep(440, 250)
        if (settings.vibrate) vibrate([30, 60, 30])
        if (settings.voice) speak(t('speech.holdEnd', { n: Math.floor(event.durationMs / 1000) }), lang)
      },
    }
  }, [settings.beep, settings.vibrate, settings.voice, target, t, lang])

  // ---- Frame loop --------------------------------------------------------------
  const lastHud = useRef(0)
  const wasHolding = useRef(false)
  const autoFinish = useRef((_endedAt: number) => {})
  const onFrame = useCallback<FrameHandler>(
    (landmarks, now, aspect, frameStats) => {
      const timing = phaseRef.current === 'active'
      const result = engine.process(landmarks, now, aspect, timing)
      const { holding, currentMs } = result.timer
      if (holding && !wasHolding.current) feedback.current.start()
      wasHolding.current = holding
      if (holding) {
        // Announce 5 s, 10 s, 15 s… once each; also the target if it is not a multiple of 5.
        const seconds = Math.floor(currentMs / 1000)
        const step = seconds === target ? seconds : Math.floor(seconds / ANNOUNCE_EVERY) * ANNOUNCE_EVERY
        if (step > announced.current) {
          announced.current = step
          feedback.current.tick(step)
        }
      }
      if (result.event) feedback.current.end(result.event)
      // The set ends by itself some time after the last hold, never during one.
      if (holding) idleWatch.activity(now)
      else if (result.event) idleWatch.activity(result.event.end)
      const idle = idleWatch.check(now, timing && result.timer.holds > 0 ? settings.autoFinish : 0)
      if (idle.warn && settings.beep) beep(550, 80)
      if (idle.endedAt !== null) autoFinish.current(idle.endedAt)
      else if (isStep && holding && currentMs >= target * 1000) autoFinish.current(now)
      if (result.event || now - lastHud.current >= 100) {
        lastHud.current = now
        setHud({
          holding,
          currentMs,
          bestMs: result.timer.bestMs,
          criteria: result.check?.criteria ?? [],
          framing: result.framing,
          person: result.personDetected,
          fps: frameStats.fps,
          lowLight: frameStats.lowLight,
          endsIn: idle.secondsLeft,
        })
      }
    },
    [engine, idleWatch, isStep, target, settings.autoFinish, settings.beep],
  )
  useFrameLoop({ videoRef: camera.videoRef, canvasRef, ready: camera.status === 'ready', detector: pose.detector, onFrame })

  // ---- Timers and wake lock ----------------------------------------------------
  const ticking = session.phase === 'countdown' || session.phase === 'rest'
  useEffect(() => {
    if (!ticking) return
    const id = window.setInterval(() => dispatch({ type: 'tick', now: performance.now() }), 1000)
    return () => window.clearInterval(id)
  }, [ticking])
  useEffect(() => {
    if (session.phase === 'countdown' && session.remaining <= 3 && settings.beep) beep(660, 100)
  }, [session.phase, session.remaining, settings.beep])
  useEffect(() => (settings.keepAwake ? keepScreenOn() : undefined), [settings.keepAwake])

  // ---- Actions -------------------------------------------------------------------
  const start = () => {
    unlockAudio()
    engine.reset()
    idleWatch.reset()
    wasHolding.current = false
    dispatch({ type: 'ready', now: performance.now() })
  }

  /** Ends the set; `endedAt` is the end of the last hold when it ends by itself. */
  const finishSet = (endedAt?: number) => {
    // A tap and the automatic end may come together: save the set only once.
    if (phaseRef.current !== 'active' && phaseRef.current !== 'paused') return
    phaseRef.current = 'summary'
    engine.stop()
    const state = engine.state
    const result: HoldSetStats = {
      bestMs: state.bestMs,
      totalMs: state.totalMs,
      holds: state.holds,
      durationMs: activeDuration(session, endedAt ?? performance.now()),
    }
    setStats(result)
    dispatch({ type: 'finish', stats: computeSetStats([], result.durationMs) })
    if (result.holds > 0) {
      void addSet({
        sessionId,
        exercise: hold,
        date: Date.now(),
        reps: result.holds,
        rejected: 0,
        durationMs: result.durationMs,
        avgDepth: null,
        holdMs: Math.round(result.bestMs),
      }).catch((e: unknown) => console.error('Could not save the set', e))
    }
    step?.onDone(result.holds > 0)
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
    wasHolding.current = false
    setHud((h) => ({ ...h, holding: false, currentMs: 0, bestMs: 0, endsIn: null }))
    const now = performance.now()
    dispatch(withRest ? { type: 'rest', seconds: settings.rest, now } : { type: 'nextNow', now })
  }

  const title = step?.title ?? t('session.setNumber', { n: session.setNumber })

  // ---- Rendering -----------------------------------------------------------------
  const mirror = facing === 'user' ? 'mirror' : undefined
  const loading = camera.status === 'starting' || (camera.status === 'ready' && pose.status === 'loading')
  const timing = session.phase === 'active' || session.phase === 'paused'
  const missing = hud.framing.missing.map((p) => t(`part.${p}`)).join(', ')
  const clock = (hud.currentMs / 1000).toFixed(1)
  const progress = Math.min(100, (hud.bestMs / (target * 1000)) * 100)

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
              <b>{t(`exercise.${hold}`)}</b>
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

        {timing && <p className="fps">{t('session.fps', { fps: hud.fps })}</p>}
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
        {session.phase === 'summary' && stats && !step && (
          <div className="overlay solid">
            <HoldSummary
              hold={hold}
              setNumber={session.setNumber}
              stats={stats}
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
          <p className="muted small">{t(`session.hint.${hold}`)}</p>
          <ul className="checks">
            <li className={hud.person ? 'ok' : 'warn'}>{hud.person ? t('session.check.person') : t('session.check.noPerson')}</li>
            <li className={hud.framing.ok ? 'ok' : 'warn'}>
              {hud.framing.ok || !hud.person ? t('session.check.parts') : t('session.check.missing', { parts: missing })}
            </li>
            <li className={hud.lowLight ? 'warn' : 'ok'}>{hud.lowLight ? t('session.check.lowLight') : t('session.check.light')}</li>
          </ul>
          {step && <p className="muted small">{t('run.autoStart')}</p>}
          <button type="button" className="btn" disabled={loading || camera.status === 'error'} onClick={start}>
            {hud.framing.ok ? t('session.ready', { n: settings.countdown }) : t('session.startAnyway', { n: settings.countdown })}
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
      {timing && (
        <footer className="session-panel counting">
          <Bib title={step ? `${title} · ${t(`exercise.${hold}`)}` : t('summary.title', { n: session.setNumber, exercise: t(`exercise.${hold}`) })}>
            <div className={hud.holding ? 'big-count' : 'big-count idle'} data-len={clock.length} aria-live="off" data-testid="hold-time">
              {clock}
            </div>
            <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
              <i style={{ width: `${progress}%` }} />
            </div>
            <div className="row-between">
              <b data-testid="hold-status">{hud.holding ? t('hold.inPosition') : t('hold.getInPosition')}</b>
              <span>{t('hold.target', { time: formatHold(target * 1000) })}</span>
            </div>
            <p className="muted small">
              {t('hold.best')} {formatHold(hud.bestMs)}
            </p>
            <ul className="checks criteria" aria-label={t('hold.inPosition')}>
              {hud.criteria.map((c) => (
                <li key={c.key} className={c.ok ? 'ok' : 'warn'}>
                  {t(`criterion.${c.key}`)}
                </li>
              ))}
            </ul>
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
