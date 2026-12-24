/** Playing a workout: real reducer, database and camera screens, fake clock or fake camera. */
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import type { PoseDetector } from '../lib/pose'
import type { Workout, WorkoutStep } from '../lib/workouts'
import { pushupPose } from '../test/poses'
import { renderWithProviders } from '../test/render'
import { WorkoutRun } from './WorkoutRun'

const quiet = { voice: false, beep: false, vibrate: false, keepAwake: false, countdown: 0 }
const step = (exercise: WorkoutStep['exercise'], unit: WorkoutStep['unit'], amount: number, rest = 0): WorkoutStep => ({ exercise, unit, amount, rest })

async function store(steps: WorkoutStep[], patch: Partial<Workout> = {}) {
  await db.workouts.put({ id: 'w', name: 'Test', rounds: 1, roundRest: 0, camera: false, createdAt: 0, steps, ...patch })
}
const count = () => screen.getByTestId('run-count').textContent
const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

/** Lets `seconds` go by, one tick at a time as each one may start a new timer. */
const pass = (seconds: number) => {
  for (let i = 0; i < seconds; i++) act(() => vi.advanceTimersByTime(1000))
}

function stubSpeech(): string[] {
  const spoken: string[] = []
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    text: string
    constructor(text: string) {
      this.text = text
    }
  })
  vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), speak: (u: { text: string }) => spoken.push(u.text) })
  return spoken
}

/** Renders the workout, then freezes the clock once it is loaded from the database. */
async function play(settings = {}, onExit = vi.fn()) {
  const view = renderWithProviders(<WorkoutRun id="w" onExit={onExit} />, { settings: { ...quiet, ...settings } })
  await screen.findByTestId('run-count')
  return { ...view, onExit }
}

beforeEach(async () => {
  await Promise.all([db.workouts.clear(), db.logs.clear(), db.sets.clear()])
  // Only the interval of the workout: Dexie needs the real setTimeout.
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('without the camera', () => {
  it('chains reps, rest and time, then logs the workout', async () => {
    await store([step('squat', 'reps', 12, 20), step('plank', 'seconds', 5)])
    const { onExit } = await play()
    expect(screen.getByText('Squats')).toBeInTheDocument()
    expect(count()).toBe('12')
    pass(30) // reps have no time limit
    expect(count()).toBe('12')

    tap('Fait')
    expect(count()).toBe('20 s')
    expect(screen.getByText('Ensuite : Planche sur les coudes, 5 s')).toBeInTheDocument()
    tap('Ajouter 15 s')
    expect(count()).toBe('35 s')
    pass(34)
    expect(count()).toBe('1 s')
    pass(1)
    expect(screen.getByText('Planche sur les coudes')).toBeInTheDocument()
    expect(count()).toBe('5 s')
    pass(5)

    expect(screen.getByRole('heading', { name: 'Séance terminée' })).toBeInTheDocument()
    expect(screen.getByTestId('run-done')).toHaveTextContent('2')
    await waitFor(async () => expect(await db.logs.count()).toBe(1))
    expect((await db.logs.toArray())[0]).toMatchObject({ name: 'Test', planned: 2, done: [{ exercise: 'squat', amount: 12 }, { exercise: 'plank' }] })
    // Declared reps are not mixed with those counted by the camera.
    expect(await db.sets.count()).toBe(0)
    tap('Revenir aux séances')
    expect(onExit).toHaveBeenCalled()
  })

  it('starts with the countdown and stops the clock during a pause', async () => {
    await store([step('plank', 'seconds', 30)])
    await play({ countdown: 3 })
    expect(count()).toBe('3')
    pass(3)
    expect(count()).toBe('30 s')
    pass(4)
    tap('Pause')
    pass(10)
    expect(count()).toBe('26 s')
    expect(screen.getByText('En pause')).toBeInTheDocument()
    tap('Reprendre')
    pass(1)
    expect(count()).toBe('25 s')
  })

  it('does not count a skipped exercise as done', async () => {
    await store([step('plank', 'seconds', 30), step('squat', 'reps', 5)])
    await play()
    tap('Passer')
    pass(3)
    tap('Fait')
    expect(screen.getByTestId('run-done')).toHaveTextContent('1')
    expect(screen.getByText('exercice fait sur 2')).toBeInTheDocument()
  })

  it('shows the round, and what is done with each leg', async () => {
    await store([step('reverselunge', 'reps', 8)], { rounds: 2, roundRest: 10 })
    await play()
    expect(screen.getByText('Tour 1 sur 2')).toBeInTheDocument()
    expect(screen.getByText(/par jambe/)).toBeInTheDocument()
    tap('Fait')
    pass(10)
    expect(screen.getByText('Tour 2 sur 2')).toBeInTheDocument()
  })

  it('announces the exercises, the half time and the end', async () => {
    const spoken = stubSpeech()
    await store([step('squat', 'reps', 5, 5), step('sideplank', 'seconds', 10)])
    await play({ voice: true, countdown: 2 })
    expect(spoken).toEqual(['Squats, 5 reps'])
    pass(2)
    tap('Fait')
    expect(spoken.slice(1)).toEqual(["C'est parti", 'Pause. Ensuite, Planche latérale, 10 s'])
    pass(5 + 5)
    expect(spoken.at(-1)).toBe('Change de côté')
    pass(5)
    expect(spoken.at(-1)).toBe('Séance terminée, bravo')
    expect(spoken.filter((s) => s === 'Change de côté')).toHaveLength(1)
  })

  it('asks before leaving, freezes the workout meanwhile and logs what was done', async () => {
    await store([step('squat', 'reps', 5, 60), step('plank', 'seconds', 30)])
    const { onExit, unmount } = await play()
    tap('Fait')
    pass(10)
    tap('Quitter')
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Quitter la séance ?')
    pass(20)
    tap('Continuer la séance')
    expect(count()).toBe('50 s')
    tap('Quitter')
    tap('Quitter')
    expect(onExit).toHaveBeenCalled()
    unmount()
    await waitFor(async () => expect((await db.logs.toArray())[0]).toMatchObject({ planned: 2, done: [{ exercise: 'squat' }] }))
  })

  it('logs nothing when nothing was done', async () => {
    await store([step('squat', 'reps', 5)])
    const { unmount } = await play()
    unmount()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(await db.logs.count()).toBe(0)
  })
})

describe('with the camera', () => {
  beforeEach(() => {
    vi.useRealTimers()
    vi.stubGlobal('isSecureContext', true)
    const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] }))
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    Object.defineProperty(HTMLMediaElement.prototype, 'readyState', { get: () => 4, configurable: true })
    Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { get: () => 1280, configurable: true })
    Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { get: () => 720, configurable: true })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })
  const detector = (detect: PoseDetector['detect']) => async (): Promise<PoseDetector> => ({ delegate: 'CPU', detect, close: () => {} })

  it('starts by itself, counts up to the target, saves the set and goes on', async () => {
    await store([step('pushup', 'reps', 2, 30), step('squat', 'reps', 5)], { camera: true })
    const pushups = detector(() => pushupPose(125 + 45 * Math.cos((performance.now() / 700) * 2 * Math.PI)))
    renderWithProviders(<WorkoutRun id="w" onExit={() => {}} loadDetector={pushups} />, { settings: quiet })
    expect(await screen.findByText(/démarre seul/)).toBeInTheDocument()
    // No tap from here to the rest that follows the second push-up.
    expect(await screen.findByText('Ensuite : Squats, 5 reps', undefined, { timeout: 8000 })).toBeInTheDocument()
    await waitFor(async () => expect(await db.sets.count()).toBe(1))
    expect((await db.sets.toArray())[0]).toMatchObject({ exercise: 'pushup', reps: 2 })
    await userEvent.click(screen.getByRole('button', { name: 'Passer la pause' }))
    await userEvent.click(screen.getByRole('button', { name: 'Fait' }))
    expect(screen.getByTestId('run-done')).toHaveTextContent('2')
  }, 15_000)

  it('continues without the camera when it is refused, and can turn it on again', async () => {
    vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValueOnce(Object.assign(new Error('no'), { name: 'NotAllowedError' }))
    await store([step('lsit', 'seconds', 10), step('pushup', 'reps', 5)], { camera: true })
    renderWithProviders(<WorkoutRun id="w" onExit={() => {}} loadDetector={detector(() => null)} />, { settings: quiet })
    await userEvent.click(await screen.findByRole('button', { name: 'Continuer sans la caméra' }))
    expect(screen.getByTestId('run-count')).toHaveTextContent('3')
    await userEvent.click(screen.getByRole('button', { name: 'Utiliser la caméra' }))
    expect(await screen.findByText(/démarre seul/)).toBeInTheDocument()
  })

  it('a camera step where nothing was counted is not done', async () => {
    await store([step('pushup', 'reps', 5), step('squat', 'reps', 5)], { camera: true })
    renderWithProviders(<WorkoutRun id="w" onExit={() => {}} loadDetector={detector(() => null)} />, { settings: quiet })
    await userEvent.click(await screen.findByRole('button', { name: /Démarrer quand même/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Terminer la série' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Passer' }))
    await userEvent.click(screen.getByRole('button', { name: 'Fait' }))
    expect(screen.getByTestId('run-done')).toHaveTextContent('1')
  })

  it('leaves through the same question', async () => {
    const onExit = vi.fn()
    await store([step('pushup', 'reps', 5)], { camera: true })
    renderWithProviders(<WorkoutRun id="w" onExit={onExit} loadDetector={detector(() => null)} />, { settings: quiet })
    await userEvent.click(await screen.findByRole('button', { name: 'Retour' }))
    await userEvent.click(screen.getByRole('button', { name: 'Quitter' }))
    expect(onExit).toHaveBeenCalled()
  })
})
