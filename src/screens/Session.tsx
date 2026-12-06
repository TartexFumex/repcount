/**
 * Workout screen: camera + skeleton overlay, setup checks, countdown,
 * live counting, end-of-set summary and rest timer.
 *
 * The heavy lifting happens outside React:
 *  - the frame loop runs in requestVideoFrameCallback (or requestAnimationFrame)
 *    and talks to the pose detector and the SetEngine directly;
 *  - React state is only refreshed about 10 times per second for the HUD,
 *    so the UI stays smooth even on mid-range phones.
 */
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { CloseIcon, SwitchCameraIcon } from '../components/Icons'
import { SetSummary } from '../components/SetSummary'
import { useCamera } from '../hooks/useCamera'
import { usePoseDetector } from '../hooks/usePoseDetector'
import { useSettings } from '../hooks/useSettings'
import { useI18n } from '../i18n'
import { averageLuminance, LOW_LIGHT_THRESHOLD } from '../lib/camera'
import { addSet } from '../lib/db'
import { drawSkeleton } from '../lib/draw'
import { EXERCISES, type ExerciseId, type FramingCheck } from '../lib/exercises'
import { beep, keepScreenOn, speak, unlockAudio, vibrate } from '../lib/feedback'
import { loadPoseDetector } from '../lib/pose'
import type { CounterPhase, RepEvent } from '../lib/repCounter'
import { activeDuration, initialSession, sessionReducer } from '../lib/sessionFlow'
import { SetEngine } from '../lib/setEngine'
import { computeSetStats, formatDuration } from '../lib/setStats'

interface Props {
  exercise: ExerciseId
  onExit: () => void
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
}

const EMPTY_HUD: Hud = {
  reps: 0,
  value: Number.NaN,
  phase: 'rest',
  framing: { ok: false, missing: [] },
  person: false,
  fps: 0,
  lowLight: false,
}

/** Unique id grouping the sets of this workout in the history. */
function newSessionId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function Session({ exercise, onExit, loadDetector = loadPoseDetector }: Props) {
  const { t, lang } = useI18n()
  const { settings } = useSettings()
  const definition = EXERCISES[exercise]

  const [facing, setFacing] = useState(settings.facingMode)
  const camera = useCamera(facing)
  const pose = usePoseDetector(settings.model, loadDetector)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const [engine] = useState(() => new SetEngine(exercise, settings.strictness))
  const [sessionId] = useState(newSessionId)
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
        return
      }
      if (settings.beep) beep(880, 120)
      if (settings.vibrate) vibrate(40)
      if (settings.voice) {
        const reached = event.count === settings.target
        speak(reached ? `${event.count}. ${t('speech.target')}` : String(event.count), lang)
      }
    },
    [settings.beep, settings.vibrate, settings.voice, settings.target, t, lang],
  )
  const onEventRef = useRef(onEvent)
  useEffect(() => {
    onEventRef.current = onEvent
  }, [onEvent])

  // ---- Frame loop: detect, measure, count, draw -----------------------------
  const detector = pose.detector
  const videoRef = camera.videoRef
  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (camera.status !== 'ready' || !detector || !video || !canvas) return
    const ctx = canvas.getContext('2d')
    // Tiny canvas used once per second to estimate the brightness.
    const probe = document.createElement('canvas')
    probe.width = 32
    probe.height = 18
    const probeCtx = probe.getContext('2d', { willReadFrequently: true })

    let stopped = false
    let handle = 0
    let frames = 0
    let fpsWindowStart = performance.now()
    let fps = 0
    let lastHud = 0
    let lastProbe = 0
    let lowLight = false
    const useVideoFrames = 'requestVideoFrameCallback' in video

    const step = () => {
      if (stopped) return
      const now = performance.now()
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth
          canvas.height = video.videoHeight
        }
        let landmarks = null
        try {
          landmarks = detector.detect(video, now)
        } catch (e) {
          console.warn('Pose detection failed on a frame', e)
        }
        const counting = phaseRef.current === 'active'
        const result = engine.process(landmarks, now, video.videoWidth / video.videoHeight, counting)
        if (ctx) drawSkeleton(ctx, landmarks)
        if (result.event) onEventRef.current(result.event)

        frames += 1
        if (now - fpsWindowStart >= 1000) {
          fps = Math.round((frames * 1000) / (now - fpsWindowStart))
          frames = 0
          fpsWindowStart = now
        }
        if (probeCtx && now - lastProbe >= 1000) {
          lastProbe = now
          probeCtx.drawImage(video, 0, 0, probe.width, probe.height)
          lowLight = averageLuminance(probeCtx.getImageData(0, 0, probe.width, probe.height).data) < LOW_LIGHT_THRESHOLD
        }
        if (result.event || now - lastHud >= 100) {
          lastHud = now
          setHud({
            reps: result.reps,
            value: result.smoothedValue,
            phase: result.phase,
            framing: result.framing,
            person: result.personDetected,
            fps,
            lowLight,
          })
        }
      }
      schedule()
    }
    const schedule = () => {
      handle = useVideoFrames ? video.requestVideoFrameCallback(step) : requestAnimationFrame(step)
    }
    schedule()
    return () => {
      stopped = true
      if (useVideoFrames) video.cancelVideoFrameCallback(handle)
      else cancelAnimationFrame(handle)
    }
  }, [camera.status, detector, engine, videoRef])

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
    dispatch({ type: 'ready', now: performance.now() })
  }

  const finishSet = () => {
    const now = performance.now()
    const stats = computeSetStats(engine.events, activeDuration(session, now))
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
  }

  const nextSet = (withRest: boolean) => {
    engine.reset()
    setHud((h) => ({ ...h, reps: 0 }))
    const now = performance.now()
    dispatch(withRest ? { type: 'rest', seconds: settings.rest, now } : { type: 'nextNow', now })
  }

  // ---- Rendering -------------------------------------------------------------
  const mirror = facing === 'user' ? 'mirror' : undefined
  const loading = camera.status === 'starting' || (camera.status === 'ready' && pose.status === 'loading')
  const counting = session.phase === 'active' || session.phase === 'paused'
  const valueLabel = Number.isFinite(hud.value)
    ? t(definition.signalLabel === 'elbow' ? 'session.signal.elbow' : 'session.signal.hip', {
        deg: Math.round(hud.value),
      })
    : ''
  const missing = hud.framing.missing.map((p) => t(`part.${p}`)).join(', ')

  return (
    <div className="session">
      <header className="session-bar">
        <button type="button" className="icon-btn" aria-label={t('common.back')} onClick={onExit}>
          <CloseIcon />
        </button>
        <div className="session-title">
          <b>{t(`exercise.${exercise}`)}</b>
          <span>
            {t('session.setNumber', { n: session.setNumber })} · {t(definition.view === 'side' ? 'view.side' : 'view.front')}
          </span>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label={t('session.switchCamera')}
          onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
        >
          <SwitchCameraIcon />
        </button>
      </header>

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
          </div>
        )}
        {camera.status === 'ready' && pose.status === 'error' && (
          <div className="overlay center" role="alert">
            <p>{t('error.model')}</p>
            <button type="button" className="btn" onClick={pose.retry}>
              {t('common.retry')}
            </button>
          </div>
        )}

        {counting && (
          <>
            <div className="big-count" aria-live="polite" data-testid="rep-count">
              {hud.reps}
            </div>
            <div className="hud">
              <b>{hud.phase === 'rest' ? t('session.phase.rest') : t('session.phase.down')}</b>
              <span>{valueLabel}</span>
              <span>{t('session.fps', { fps: hud.fps })}</span>
            </div>
          </>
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
        {session.phase === 'summary' && session.lastStats && (
          <div className="overlay solid">
            <SetSummary
              exercise={exercise}
              setNumber={session.setNumber}
              stats={session.lastStats}
              target={settings.target}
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
        <footer className="session-panel">
          <div className="row-between small">
            <span>{t('session.target', { n: settings.target })}</span>
            <span>{t('session.setNumber', { n: session.setNumber })}</span>
          </div>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={settings.target} aria-valuenow={hud.reps}>
            <i style={{ width: `${Math.min(100, (hud.reps / settings.target) * 100)}%` }} />
          </div>
          <div className="row2">
            {session.phase === 'active' ? (
              <button type="button" className="btn ghost" onClick={() => dispatch({ type: 'pause', now: performance.now() })}>
                {t('session.pause')}
              </button>
            ) : (
              <button type="button" className="btn ghost" onClick={() => dispatch({ type: 'resume', now: performance.now() })}>
                {t('session.resume')}
              </button>
            )}
            <button type="button" className="btn" onClick={finishSet}>
              {t('session.finishSet')}
            </button>
          </div>
        </footer>
      )}
    </div>
  )
}
