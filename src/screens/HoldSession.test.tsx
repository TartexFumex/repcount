/**
 * Integration tests of the timed hold screen: real React tree, real
 * HoldEngine, real IndexedDB (in memory); only the camera and the neural
 * network are replaced by fakes "filming" a person holding a position.
 */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import type { Landmark } from '../lib/landmarks'
import type { PoseDetector } from '../lib/pose'
import { humanFlagPose, lsitPose, plancheStagePose } from '../test/poses'
import { renderWithProviders } from '../test/render'
import { HoldSession } from './HoldSession'

/** Fake detector alternating `inMs` in a clean L-sit and `outMs` with the legs down. */
function lsitDetector(inMs = 1600, outMs = 700): PoseDetector {
  const start = performance.now()
  return {
    delegate: 'GPU',
    detect: () => {
      const t = (performance.now() - start) % (inMs + outMs)
      return t < inMs ? lsitPose() : lsitPose({ legDrop: 60 })
    },
    close: () => {},
  }
}

const staticDetector = (pose: Landmark[] | null): PoseDetector => ({ delegate: 'GPU', detect: () => pose, close: () => {} })

beforeEach(async () => {
  await db.sets.clear()
  vi.stubGlobal('isSecureContext', true)
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] }))
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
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

const quiet = { voice: false, beep: false, vibrate: false, keepAwake: false }

describe('HoldSession', () => {
  it('times an L-sit end to end, shows the summary and saves the best hold', async () => {
    const onExit = vi.fn()
    renderWithProviders(<HoldSession hold="lsit" onExit={onExit} loadDetector={async () => lsitDetector()} />, {
      settings: { ...quiet, countdown: 0, holdTarget: 30 },
    })
    expect(await screen.findByText('L-sit')).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: /Je suis en place/ }))

    // The clock runs while in position…
    await waitFor(() => expect(screen.getByTestId('hold-status')).toHaveTextContent('En position'), { timeout: 4000 })
    expect(screen.getByText('Objectif 30 s')).toBeInTheDocument()
    // …and a finished hold of more than 1 s is recorded.
    await waitFor(() => expect(screen.getByText(/Meilleur maintien 1 s/)).toBeInTheDocument(), { timeout: 5000 })

    await userEvent.click(screen.getByRole('button', { name: 'Terminer la série' }))
    expect(Number(screen.getByTestId('summary-holds').textContent)).toBeGreaterThanOrEqual(1)
    expect(screen.getByTestId('summary-hold')).toHaveTextContent(/^1 s$/)
    expect(screen.getByText('Objectif 30 s')).toBeInTheDocument()

    await waitFor(async () => expect(await db.sets.count()).toBe(1))
    const [saved] = await db.sets.toArray()
    expect(saved).toMatchObject({ exercise: 'lsit', rejected: 0, avgDepth: null })
    expect(saved.holdMs).toBeGreaterThanOrEqual(1000)
    expect(saved.holdMs).toBeLessThan(2000)
    expect(saved.reps).toBeGreaterThanOrEqual(1)

    await userEvent.click(screen.getByRole('button', { name: 'Terminer la séance' }))
    expect(onExit).toHaveBeenCalled()
  }, 15_000)

  it('lists the live criteria and which ones fail', async () => {
    renderWithProviders(
      <HoldSession hold="lsit" onExit={() => {}} loadDetector={async () => staticDetector(lsitPose({ legDrop: 60 }))} />,
      { settings: { ...quiet, countdown: 0 }, lang: 'en' },
    )
    await userEvent.click(await screen.findByRole('button', { name: /in position/ }))
    const list = await screen.findByRole('list', { name: 'In position' })
    await waitFor(() => expect(within(list).getByText('Legs horizontal')).toHaveClass('warn'))
    expect(within(list).getByText('Arms straight')).toHaveClass('ok')
    expect(screen.getByTestId('hold-status')).toHaveTextContent('Get into position')
    expect(screen.getByTestId('hold-time')).toHaveClass('idle')
  })

  it('does not save a set without any hold', async () => {
    renderWithProviders(
      <HoldSession hold="lsit" onExit={() => {}} loadDetector={async () => staticDetector(lsitPose({ elbowBend: 80 }))} />,
      { settings: { ...quiet, countdown: 0 } },
    )
    await userEvent.click(await screen.findByRole('button', { name: /Je suis en place/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Terminer la série' }))
    expect(screen.getByTestId('summary-holds')).toHaveTextContent('0')
    expect(screen.getByText("Aucun maintien d'au moins 1 s n'a été détecté.")).toBeInTheDocument()
    expect(await db.sets.count()).toBe(0)
  })

  it('a hold still in progress is counted when the set is finished', async () => {
    renderWithProviders(
      <HoldSession hold="humanflag" onExit={() => {}} loadDetector={async () => staticDetector(humanFlagPose())} />,
      { settings: { ...quiet, countdown: 0, holdTarget: 5 }, lang: 'en' },
    )
    await userEvent.click(await screen.findByRole('button', { name: /in position/ }))
    await waitFor(() => expect(Number(screen.getByTestId('hold-time').textContent)).toBeGreaterThanOrEqual(1.2), {
      timeout: 4000,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Finish set' }))
    expect(screen.getByTestId('summary-holds')).toHaveTextContent('1')
    await waitFor(async () => expect((await db.sets.toArray())[0]?.exercise).toBe('humanflag'))
  }, 10_000)

  it('announces the end of a hold by voice', async () => {
    const spoken: string[] = []
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      text: string
      lang = ''
      rate = 1
      constructor(text: string) {
        this.text = text
      }
    })
    vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), speak: (u: { text: string }) => spoken.push(u.text), getVoices: () => [] })
    renderWithProviders(<HoldSession hold="lsit" onExit={() => {}} loadDetector={async () => lsitDetector()} />, {
      settings: { ...quiet, voice: true, countdown: 0 },
    })
    await userEvent.click(await screen.findByRole('button', { name: /Je suis en place/ }))
    await waitFor(() => expect(spoken.some((s) => /seconde/.test(s))).toBe(true), { timeout: 5000 })
  }, 10_000)

  it('starts the next set from zero after the rest', async () => {
    renderWithProviders(<HoldSession hold="lsit" onExit={() => {}} loadDetector={async () => staticDetector(lsitPose())} />, {
      settings: { ...quiet, countdown: 0, rest: 30 },
    })
    await userEvent.click(await screen.findByRole('button', { name: /Je suis en place/ }))
    await waitFor(() => expect(Number(screen.getByTestId('hold-time').textContent)).toBeGreaterThanOrEqual(1.1), {
      timeout: 4000,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Terminer la série' }))
    await userEvent.click(screen.getByRole('button', { name: 'Repos 0:30, puis série 2' }))
    expect(screen.getByText('Repos')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Passer le repos' }))
    expect(screen.getAllByText(/Série 2/).length).toBeGreaterThan(0)
    expect(screen.getByText(/Meilleur maintien 0 s/)).toBeInTheDocument()
  }, 10_000)

  it('ends the set by itself after the last hold, but never during a hold', async () => {
    let inPosition = true
    const detector: PoseDetector = {
      delegate: 'GPU',
      detect: () => (inPosition ? lsitPose() : null),
      close: () => {},
    }
    renderWithProviders(<HoldSession hold="lsit" onExit={() => {}} loadDetector={async () => detector} />, {
      settings: { ...quiet, countdown: 0, autoFinish: 1 },
    })
    await userEvent.click(await screen.findByRole('button', { name: /Je suis en place/ }))
    await waitFor(() => expect(Number(screen.getByTestId('hold-time').textContent)).toBeGreaterThanOrEqual(2), {
      timeout: 5000,
    })
    inPosition = false
    expect(await screen.findByTestId('summary-holds', undefined, { timeout: 5000 })).toHaveTextContent('1')
    await waitFor(async () => expect(await db.sets.count()).toBe(1))
    const [saved] = await db.sets.toArray()
    expect(saved.durationMs - saved.holdMs!).toBeLessThan(500)
  }, 15_000)

  it('does not add the pause to the hold', async () => {
    renderWithProviders(<HoldSession hold="lsit" onExit={() => {}} loadDetector={async () => staticDetector(lsitPose())} />, {
      settings: { ...quiet, countdown: 0 },
    })
    await userEvent.click(await screen.findByRole('button', { name: /Je suis en place/ }))
    await waitFor(() => expect(Number(screen.getByTestId('hold-time').textContent)).toBeGreaterThanOrEqual(1.2), {
      timeout: 4000,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    await new Promise((resolve) => setTimeout(resolve, 2500))
    await userEvent.click(screen.getByRole('button', { name: 'Reprendre' }))
    await userEvent.click(screen.getByRole('button', { name: 'Terminer la série' }))
    await waitFor(async () => expect(await db.sets.count()).toBe(1))
    expect((await db.sets.toArray())[0].holdMs).toBeLessThan(2500)
  }, 15_000)

  it('pauses and resumes', async () => {
    renderWithProviders(<HoldSession hold="planche" onExit={() => {}} loadDetector={async () => staticDetector(null)} />, {
      settings: { ...quiet, countdown: 0 },
      lang: 'en',
    })
    await userEvent.click(await screen.findByRole('button', { name: /Start anyway/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByText('Paused')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }))
    expect(screen.queryByText('Paused')).not.toBeInTheDocument()
  })

  it('explains what is missing during setup and shows the placement hint', async () => {
    renderWithProviders(
      <HoldSession hold="lsit" onExit={() => {}} loadDetector={async () => staticDetector(lsitPose({ hide: [27, 28] }))} />,
      { settings: quiet },
    )
    expect(await screen.findByText('Non visibles : cheville')).toBeInTheDocument()
    expect(screen.getByText(/Vue de profil/)).toBeInTheDocument()
    expect(screen.getByText(/mains et tes pieds visibles/)).toBeInTheDocument()
  })

  it('says when nobody is in the frame, and leaves with the back button', async () => {
    const onExit = vi.fn()
    renderWithProviders(<HoldSession hold="handstand" onExit={onExit} loadDetector={async () => staticDetector(null)} />, {
      settings: quiet,
      lang: 'en',
    })
    expect(await screen.findByText('No one detected yet')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(onExit).toHaveBeenCalled()
  })

  it('explains a model loading failure and retries', async () => {
    const loader = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(staticDetector(null))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderWithProviders(<HoldSession hold="frontlever" onExit={() => {}} loadDetector={loader} />, { settings: quiet, lang: 'en' })
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No one detected yet')).toBeInTheDocument()
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('shows the countdown and allows cancelling it', async () => {
    renderWithProviders(<HoldSession hold="lsit" onExit={() => {}} loadDetector={async () => staticDetector(null)} />, {
      settings: { ...quiet, countdown: 5 },
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Démarrer quand même dans 5 s' }))
    expect(screen.getByTestId('countdown')).toHaveTextContent('5')
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(screen.queryByTestId('countdown')).not.toBeInTheDocument()
  })

  it('goes straight to the next set when rest is disabled', async () => {
    renderWithProviders(<HoldSession hold="planche" onExit={() => {}} loadDetector={async () => staticDetector(null)} />, {
      settings: { ...quiet, countdown: 0, rest: 0 },
    })
    await userEvent.click(await screen.findByRole('button', { name: /Démarrer quand même/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Terminer la série' }))
    await userEvent.click(screen.getByRole('button', { name: 'Série suivante maintenant' }))
    expect(screen.getAllByText(/Série 2/).length).toBeGreaterThan(0)
    expect(screen.queryByText('Repos')).not.toBeInTheDocument()
  })

  it('switches between the front and back cameras', async () => {
    renderWithProviders(<HoldSession hold="lsit" onExit={() => {}} loadDetector={async () => staticDetector(null)} />, {
      settings: quiet,
      lang: 'en',
    })
    await screen.findByText('No one detected yet')
    await userEvent.click(screen.getByRole('button', { name: /camera/i }))
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(2)
  })

  it('times an advanced tuck planche and saves it under its own stage', async () => {
    renderWithProviders(
      <HoldSession
        hold="advtuckplanche"
        onExit={() => {}}
        loadDetector={async () => staticDetector(plancheStagePose({ hipAngle: 95, kneeAngle: 90, torsoTilt: 0 }))}
      />,
      { settings: { ...quiet, countdown: 0 } },
    )
    expect(await screen.findByText('Planche advanced tuck')).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: /Je suis en place/ }))
    const list = await screen.findByRole('list', { name: 'En position' })
    await waitFor(() => expect(within(list).getByText('Hanches ouvertes (cuisses loin de la poitrine)')).toHaveClass('ok'))
    await waitFor(() => expect(Number(screen.getByTestId('hold-time').textContent)).toBeGreaterThanOrEqual(1.1), {
      timeout: 4000,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Terminer la série' }))
    await waitFor(async () => expect((await db.sets.toArray())[0]?.exercise).toBe('advtuckplanche'))
  }, 10_000)

  it('shows which criterion is missing for a tuck held as an advanced tuck', async () => {
    renderWithProviders(
      <HoldSession hold="advtuckplanche" onExit={() => {}} loadDetector={async () => staticDetector(plancheStagePose())} />,
      { settings: { ...quiet, countdown: 0 }, lang: 'en' },
    )
    await userEvent.click(await screen.findByRole('button', { name: /in position/ }))
    const list = await screen.findByRole('list', { name: 'In position' })
    await waitFor(() => expect(within(list).getByText('Hips open (thighs away from the chest)')).toHaveClass('warn'))
    expect(within(list).getByText('Knees tucked')).toHaveClass('ok')
    expect(screen.getByTestId('hold-status')).toHaveTextContent('Get into position')
  })
})
