/**
 * Integration tests of the workout screen: real React tree, real SetEngine,
 * real IndexedDB (in memory); only the camera and the neural network are
 * replaced by fakes that "film" a person doing push-ups.
 */
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import type { Landmark } from '../lib/landmarks'
import type { PoseDetector } from '../lib/pose'
import { jumpingJackPose, pushupPose } from '../test/poses'
import { renderWithProviders } from '../test/render'
import { Session } from './Session'

/** Fake detector: a person doing one push-up every `periodMs`. */
function pushupDetector(periodMs = 700): PoseDetector {
  const start = performance.now()
  return {
    delegate: 'CPU',
    detect: () => {
      const phase = ((performance.now() - start) % periodMs) / periodMs
      return pushupPose(80 + 90 * (0.5 + 0.5 * Math.cos(phase * 2 * Math.PI)))
    },
    close: () => {},
  }
}

/** Fake detector: a person doing jumping jacks (arms and legs together). */
function jumpingJackDetector(periodMs = 800): PoseDetector {
  const start = performance.now()
  return {
    delegate: 'GPU',
    detect: () => {
      const phase = ((performance.now() - start) % periodMs) / periodMs
      const up = 0.5 - 0.5 * Math.cos(phase * 2 * Math.PI) // 0 = arms down, 1 = arms up
      return jumpingJackPose(15 + 145 * up, 1 + 1.5 * up, { aspect: 16 / 9 })
    },
    close: () => {},
  }
}

const staticDetector = (pose: Landmark[] | null): PoseDetector => ({ delegate: 'GPU', detect: () => pose, close: () => {} })

let getUserMedia: ReturnType<typeof vi.fn>

beforeEach(async () => {
  await db.sets.clear()
  vi.stubGlobal('isSecureContext', true)
  getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] }))
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
  // jsdom has no media pipeline: pretend a 1280×720 video is playing.
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  Object.defineProperty(HTMLMediaElement.prototype, 'readyState', { get: () => 4, configurable: true })
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { get: () => 1280, configurable: true })
  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { get: () => 720, configurable: true })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** Records what the voice says. */
function stubSpeech(): string[] {
  const spoken: string[] = []
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    text: string
    lang = ''
    rate = 1
    constructor(text: string) {
      this.text = text
    }
  })
  vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), speak: (u: { text: string }) => spoken.push(u.text) })
  return spoken
}

/** Fake detector: `reps` push-ups once started, then a shallow attempt, then `after`. */
function stoppingDetector(reps: number, after: Landmark[] | null = pushupPose(170)) {
  const period = 700
  let start = Number.POSITIVE_INFINITY
  const detector: PoseDetector = {
    delegate: 'CPU',
    detect: () => {
      const t = performance.now() - start
      if (t < 0) return pushupPose(170)
      const rep = Math.floor(t / period)
      if (rep > reps) return after
      const low = rep === reps ? 120 : 80
      return pushupPose(low + (170 - low) * (0.5 + 0.5 * Math.cos(((t % period) / period) * 2 * Math.PI)))
    },
    close: () => {},
  }
  return { detector, go: () => (start = performance.now()) }
}

const quiet = { voice: false, beep: false, vibrate: false, keepAwake: false }

describe('Session', () => {
  it('counts push-ups end to end, shows the summary and saves the set', async () => {
    const onExit = vi.fn()
    renderWithProviders(
      <Session exercise="pushup" onExit={onExit} loadDetector={async () => pushupDetector()} />,
      { settings: { ...quiet, countdown: 0, target: 3 } },
    )
    const start = await screen.findByRole('button', { name: /Je suis en place/ })
    expect(screen.getByText('Personne détectée')).toBeInTheDocument()
    expect(screen.getByText('Articulations nécessaires détectées')).toBeInTheDocument()

    await userEvent.click(start)
    await waitFor(() => expect(Number(screen.getByTestId('rep-count').textContent)).toBeGreaterThanOrEqual(3), {
      timeout: 5000,
    })
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '3')

    await userEvent.click(screen.getByRole('button', { name: 'Terminer la série' }))
    const reps = Number(screen.getByTestId('summary-reps').textContent)
    expect(reps).toBeGreaterThanOrEqual(3)
    expect(screen.getByText('Objectif atteint')).toBeInTheDocument()

    await waitFor(async () => expect(await db.sets.count()).toBe(1))
    const [saved] = await db.sets.toArray()
    expect(saved).toMatchObject({ exercise: 'pushup', reps })
    expect(saved.avgDepth).toBeGreaterThan(75)
    expect(saved.avgDepth).toBeLessThan(100)

    await userEvent.click(screen.getByRole('button', { name: 'Terminer la séance' }))
    expect(onExit).toHaveBeenCalled()
  }, 15_000)

  it('counts jumping jacks end to end', async () => {
    renderWithProviders(
      <Session exercise="jumpingjack" onExit={() => {}} loadDetector={async () => jumpingJackDetector()} />,
      { settings: { ...quiet, countdown: 0 }, lang: 'en' },
    )
    expect(await screen.findByText(/about 3 m in front of you/)).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: /in position/ }))
    await waitFor(() => expect(Number(screen.getByTestId('rep-count').textContent)).toBeGreaterThanOrEqual(3), {
      timeout: 6000,
    })
    expect(screen.getByText(/^arms \d+°$/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Finish set' }))
    await waitFor(async () => expect((await db.sets.toArray())[0]?.exercise).toBe('jumpingjack'))
  }, 15_000)

  it('starts the next set from zero, after the rest', async () => {
    renderWithProviders(<Session exercise="pushup" onExit={() => {}} loadDetector={async () => pushupDetector()} />, {
      settings: { ...quiet, countdown: 0, rest: 30 },
    })
    await userEvent.click(await screen.findByRole('button', { name: /Je suis en place/ }))
    await waitFor(() => expect(Number(screen.getByTestId('rep-count').textContent)).toBeGreaterThanOrEqual(1), {
      timeout: 5000,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Terminer la série' }))
    await userEvent.click(screen.getByRole('button', { name: 'Repos 0:30, puis série 2' }))
    expect(screen.getByText('Repos')).toBeInTheDocument()
    expect(screen.getByText('Ensuite : série 2')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Passer le repos' }))
    expect(screen.getByTestId('rep-count')).toHaveTextContent('0')
    expect(screen.getAllByText(/Série 2/).length).toBeGreaterThan(0)
  }, 15_000)

  it('ends the set by itself, saves it once, without what follows the last rep', async () => {
    const spoken = stubSpeech()
    const { detector, go } = stoppingDetector(2, null)
    renderWithProviders(<Session exercise="pushup" onExit={() => {}} loadDetector={async () => detector} />, {
      settings: { ...quiet, voice: true, countdown: 0, autoFinish: 2 },
    })
    await userEvent.click(await screen.findByRole('button', { name: /Je suis en place/ }))
    go()
    expect(await screen.findByText(/Fin de la série dans \d s/, undefined, { timeout: 5000 })).toBeInTheDocument()
    expect(await screen.findByTestId('summary-reps', undefined, { timeout: 5000 })).toHaveTextContent('2')
    expect(screen.getByTestId('summary-rejected')).toHaveTextContent('0')
    expect(spoken).toContain('Série terminée')
    await new Promise((resolve) => setTimeout(resolve, 200))
    const saved = await db.sets.toArray()
    expect(saved).toHaveLength(1)
    // Two reps of 0.7 s: the 2 s of waiting are not part of the set.
    expect(saved[0]).toMatchObject({ reps: 2, rejected: 0 })
    expect(saved[0].durationMs).toBeLessThan(2000)
  }, 15_000)

  it.each([
    ['disabled', { autoFinish: 0 }, 1],
    ['no rep was counted yet', { autoFinish: 1 }, 0],
  ])('does not end the set by itself when %s', async (_name, settings, reps) => {
    const { detector, go } = stoppingDetector(reps)
    renderWithProviders(<Session exercise="pushup" onExit={() => {}} loadDetector={async () => detector} />, {
      settings: { ...quiet, countdown: 0, ...settings },
    })
    await userEvent.click(await screen.findByRole('button', { name: /Je suis en place/ }))
    go()
    await new Promise((resolve) => setTimeout(resolve, 3000))
    expect(screen.getByTestId('rep-count')).toHaveTextContent(String(reps))
    expect(screen.queryByTestId('summary-reps')).not.toBeInTheDocument()
  }, 15_000)

  it('does not end the set during a pause', async () => {
    const { detector, go } = stoppingDetector(1)
    renderWithProviders(<Session exercise="pushup" onExit={() => {}} loadDetector={async () => detector} />, {
      settings: { ...quiet, countdown: 0, autoFinish: 2 },
    })
    await userEvent.click(await screen.findByRole('button', { name: /Je suis en place/ }))
    go()
    await waitFor(() => expect(screen.getByTestId('rep-count')).toHaveTextContent('1'), { timeout: 5000 })
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    await new Promise((resolve) => setTimeout(resolve, 2500))
    expect(screen.getByText('En pause')).toBeInTheDocument()
    // The clock restarts from zero after the pause, then ends the set.
    await userEvent.click(screen.getByRole('button', { name: 'Reprendre' }))
    expect(screen.queryByTestId('summary-reps')).not.toBeInTheDocument()
    expect(await screen.findByTestId('summary-reps', undefined, { timeout: 5000 })).toHaveTextContent('1')
  }, 15_000)

  it.each([
    ['too shallow', (low: number) => pushupPose(Math.max(low, 120)), 'Plus bas'],
    ['sagging', (low: number) => pushupPose(low, 125), 'Gaine le corps'],
  ])('says why a rep is rejected: %s', async (_name, pose, message) => {
    const spoken = stubSpeech()
    const start = performance.now()
    const detector: PoseDetector = {
      delegate: 'CPU',
      detect: () => pose(125 + 45 * Math.cos(((performance.now() - start) / 800) * 2 * Math.PI)),
      close: () => {},
    }
    renderWithProviders(<Session exercise="pushup" onExit={() => {}} loadDetector={async () => detector} />, {
      settings: { ...quiet, voice: true, countdown: 0 },
    })
    await userEvent.click(await screen.findByRole('button', { name: /Je suis en place/ }))
    await waitFor(() => expect(spoken).toContain(message), { timeout: 5000 })
    expect(screen.getByTestId('rep-count')).toHaveTextContent('0')
  }, 10_000)

  it('does not save an empty set', async () => {
    renderWithProviders(
      <Session exercise="pushup" onExit={() => {}} loadDetector={async () => staticDetector(pushupPose(170))} />,
      { settings: { ...quiet, countdown: 0 } },
    )
    await userEvent.click(await screen.findByRole('button', { name: /Je suis en place/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Terminer la série' }))
    expect(screen.getByTestId('summary-reps')).toHaveTextContent('0')
    expect(await db.sets.count()).toBe(0)
  })

  it('pauses and resumes', async () => {
    renderWithProviders(
      <Session exercise="pushup" onExit={() => {}} loadDetector={async () => staticDetector(pushupPose(170))} />,
      { settings: { ...quiet, countdown: 0 }, lang: 'en' },
    )
    await userEvent.click(await screen.findByRole('button', { name: /in position/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByText('Paused')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }))
    expect(screen.queryByText('Paused')).not.toBeInTheDocument()
  })

  it('shows the countdown and allows cancelling it', async () => {
    renderWithProviders(
      <Session exercise="situp" onExit={() => {}} loadDetector={async () => staticDetector(null)} />,
      { settings: { ...quiet, countdown: 5 } },
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Démarrer quand même dans 5 s' }))
    expect(screen.getByTestId('countdown')).toHaveTextContent('5')
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(screen.queryByTestId('countdown')).not.toBeInTheDocument()
  })

  it('explains what is missing during setup', async () => {
    renderWithProviders(
      <Session
        exercise="pushup"
        onExit={() => {}}
        loadDetector={async () => staticDetector(pushupPose(170, 175, { hide: [27, 28] }))}
      />,
      { settings: quiet },
    )
    expect(await screen.findByText('Non visibles : cheville')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Démarrer quand même/ })).toBeEnabled()
  })

  it('says when nobody is in the frame', async () => {
    renderWithProviders(<Session exercise="pullup" onExit={() => {}} loadDetector={async () => staticDetector(null)} />, {
      settings: quiet,
      lang: 'en',
    })
    expect(await screen.findByText('No one detected yet')).toBeInTheDocument()
    expect(screen.getByText(/2 to 3 m in front of you/)).toBeInTheDocument()
  })

  it('explains a refused camera permission and retries', async () => {
    getUserMedia.mockRejectedValueOnce(Object.assign(new Error('no'), { name: 'NotAllowedError' }))
    renderWithProviders(<Session exercise="pushup" onExit={() => {}} loadDetector={async () => staticDetector(null)} />, {
      settings: quiet,
    })
    expect(await screen.findByRole('alert')).toHaveTextContent("L'accès à la caméra a été refusé")
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    expect(getUserMedia).toHaveBeenCalledTimes(2)
  })

  it('explains a model loading failure and retries', async () => {
    const loader = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(staticDetector(null))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderWithProviders(<Session exercise="pushup" onExit={() => {}} loadDetector={loader} />, { settings: quiet })
    expect(await screen.findByRole('alert')).toHaveTextContent("Le modèle IA n'a pas pu être chargé")
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('button', { name: /Démarrer quand même/ })).toBeEnabled()
  })

  it('switches between the front and back cameras', async () => {
    renderWithProviders(<Session exercise="pushup" onExit={() => {}} loadDetector={async () => staticDetector(null)} />, {
      settings: quiet,
    })
    await screen.findByRole('button', { name: /Démarrer/ })
    await userEvent.click(screen.getByRole('button', { name: 'Changer de caméra' }))
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2))
    expect(getUserMedia.mock.calls[1][0].video.facingMode).toBe('environment')
  })

  it('leaves with the close button', async () => {
    const onExit = vi.fn()
    renderWithProviders(<Session exercise="pushup" onExit={onExit} loadDetector={async () => staticDetector(null)} />, {
      settings: quiet,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Retour' }))
    expect(onExit).toHaveBeenCalled()
  })
})
