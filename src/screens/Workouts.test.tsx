/** Workouts, from the list to the editor and the library, through the real router. */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { db } from '../lib/db'
import { LIBRARY_IDS } from '../lib/library'
import { DEFAULT_SETTINGS, loadSettings, STORAGE_KEY } from '../lib/settings'
import type { Workout } from '../lib/workouts'

const stored: Workout = {
  id: 'w1',
  name: 'Mes jambes',
  rounds: 2,
  roundRest: 60,
  camera: false,
  createdAt: 1,
  steps: [
    { exercise: 'squat', unit: 'reps', amount: 15, rest: 30 },
    { exercise: 'pushup', unit: 'reps', amount: 10, rest: 0 },
  ],
}

function open(hash: string, language = 'fr') {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...DEFAULT_SETTINGS, language, guideSeen: true }))
  window.history.replaceState(null, '', hash)
  return render(<App />)
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const click = (name: string | RegExp) => userEvent.click(button(name))
const findHeading = (name: string) => screen.findByRole('heading', { name, level: 1 })

beforeEach(async () => {
  // As in recent versions of Chrome, which return a promise.
  window.scrollTo = vi.fn(async () => {}) as never
  await Promise.all([db.workouts.clear(), db.logs.clear(), db.sets.clear()])
})

afterEach(() => vi.restoreAllMocks())

describe('creating a workout', () => {
  it('chains reps and time with a rest, then saves and shows the workout', async () => {
    open('#/workouts')
    expect(await screen.findByText('Tu n’as pas encore créé de séance.')).toBeInTheDocument()
    await click('Créer une séance')
    await findHeading('Ma séance')
    expect(button('Enregistrer')).toBeDisabled()
    const name = screen.getByLabelText('Nom')
    await userEvent.clear(name)
    await userEvent.type(name, 'Matin')

    // First exercise, found by typing without the accent or the capital.
    await click('Ajouter un exercice')
    await userEvent.type(await screen.findByRole('searchbox'), 'squats bulg')
    await click('Ajouter : Squats bulgares')
    await waitFor(() => expect(window.location.hash).toBe('#/workouts/new/edit'))
    expect(screen.getByLabelText('Nom')).toHaveValue('Matin') // the draft survived the picker
    await click('Nombre de reps : plus')

    await click('Ajouter un exercice')
    await userEvent.click(await screen.findByRole('button', { name: 'Ajouter : Planche sur les coudes' }))
    await waitFor(() => expect(window.location.hash).toBe('#/workouts/new/edit'))
    const seconds = screen.getByLabelText('Durée (s)')
    await userEvent.clear(seconds)
    await userEvent.type(seconds, '75')

    // The rest after the first exercise, now that another one follows.
    await click(/Squats bulgares/)
    await click('Pause après (s) : plus')
    await click('Tours : moins')
    await click(/^Enregistrer/)

    await findHeading('Matin')
    expect(screen.getByText('9 reps')).toBeInTheDocument()
    expect(screen.getByText('1:15')).toBeInTheDocument()
    expect(screen.getByText('Pause 35 s')).toBeInTheDocument()
    const [saved] = await db.workouts.toArray()
    expect(saved).toMatchObject({ name: 'Matin', rounds: 2, camera: false })
    expect(saved.steps).toEqual([
      { exercise: 'splitsquat', unit: 'reps', amount: 9, rest: 35 },
      { exercise: 'plank', unit: 'seconds', amount: 75, rest: 30 },
    ])
    // The editor was replaced: "back" goes to the list, not to an empty editor.
    await click('Retour')
    await findHeading('Séances')
    expect(within(await screen.findByTestId('my-workouts')).getByText('Matin')).toBeInTheDocument()
  })
})

describe('editing a workout', () => {
  beforeEach(async () => {
    await db.workouts.add(stored)
  })

  it('reorders, switches to time, removes a step and keeps the same workout', async () => {
    open('#/workouts/w1/edit')
    await screen.findByLabelText('Nom')
    await click(/Squats/)
    expect(button('Monter')).toBeDisabled()
    await click('Descendre')
    const names = () => within(screen.getByTestId('editor-steps')).getAllByRole('button', { expanded: undefined }).map((b) => b.textContent)
    expect(names()[0]).toContain('Pompes')
    expect(button('Descendre')).toBeDisabled()
    await click('Temps')
    expect(screen.getByLabelText('Durée (s)')).toHaveValue(30)
    await click('Répétitions') // back to the usual amount
    expect(screen.getByLabelText('Nombre de reps')).toHaveValue(15)
    await click(/^Pompes/)
    await click('Retirer')
    await userEvent.click(screen.getByRole('switch', { name: /Caméra/ }))
    await click(/^Enregistrer/)
    await findHeading('Mes jambes')
    expect(await db.workouts.toArray()).toEqual([
      { ...stored, camera: true, steps: [{ exercise: 'squat', unit: 'reps', amount: 15, rest: 30 }] },
    ])
  })

  it('gives a default name rather than none', async () => {
    open('#/workouts/w1/edit')
    await userEvent.clear(await screen.findByLabelText('Nom'))
    await click(/^Enregistrer/)
    await waitFor(async () => expect((await db.workouts.get('w1'))?.name).toBe('Ma séance'))
  })

  it('asks for a confirmation before deleting', async () => {
    open('#/workouts/w1/edit')
    await screen.findByLabelText('Nom')
    await click('Supprimer cette séance')
    expect(await db.workouts.count()).toBe(1)
    await click('Confirmer la suppression')
    await findHeading('Séances')
    expect(await db.workouts.count()).toBe(0)
  })

  it('says so when the workout cannot be saved, and keeps the draft', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(db.workouts, 'put').mockRejectedValueOnce(new Error('quota'))
    open('#/workouts/w1/edit')
    await screen.findByLabelText('Nom')
    await click(/^Enregistrer/)
    expect(await screen.findByRole('alert')).toHaveTextContent('n’a pas pu être enregistrée')
    expect(screen.getByLabelText('Nom')).toHaveValue('Mes jambes')
  })
})

describe('ready-made workouts', () => {
  it('are filtered by level and part of the body', async () => {
    open('#/workouts', 'en')
    await findHeading('Workouts')
    const list = () => screen.getByTestId('presets')
    await click('Advanced')
    await click('Legs')
    expect(within(list()).getByText('Explosive legs')).toBeInTheDocument()
    expect(within(list()).getAllByRole('button')).toHaveLength(1)
    await click('Beginner')
    expect(within(list()).getByText('Gentle legs')).toBeInTheDocument()
    await click('Stretching')
    expect(within(list()).getByText('Cool down')).toBeInTheDocument()
  })

  it('can be copied: the copy is a new workout, the original stays', async () => {
    open('#/workouts/preset-upper-intermediate')
    await findHeading('Pousser et tirer')
    expect(screen.getByText(/Intermédiaire/)).toBeInTheDocument()
    await click('Copier et modifier')
    expect(await screen.findByLabelText('Nom')).toHaveValue('Pousser et tirer')
    expect(screen.queryByRole('button', { name: 'Supprimer cette séance' })).not.toBeInTheDocument()
    await click(/^Enregistrer/)
    await waitFor(async () => expect(await db.workouts.count()).toBe(1))
    const [copy] = await db.workouts.toArray()
    expect(copy.id).not.toMatch(/^preset-/)
    expect(copy.steps).toHaveLength(4)
  })

  it('remembers the camera choice, and tells which exercises it follows', async () => {
    open('#/workouts/preset-upper-intermediate')
    await findHeading('Pousser et tirer')
    expect(screen.queryByText('Suivi par la caméra')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('switch', { name: /Caméra/ }))
    expect(screen.getAllByText('Suivi par la caméra')).toHaveLength(2) // push-ups and pull-ups
    expect(loadSettings().presetCamera).toBe(true)
  })

  it('has no camera switch to turn on when it recognises nothing', async () => {
    open('#/workouts/preset-legs-beginner')
    await findHeading('Jambes en douceur')
    expect(screen.getByRole('switch', { name: /ne reconnaît aucun/ })).toBeDisabled()
  })
})

describe('workout page', () => {
  it('turns the camera of a custom workout on', async () => {
    await db.workouts.add(stored)
    open('#/workouts/w1')
    await findHeading('Mes jambes')
    await userEvent.click(screen.getByRole('switch', { name: /Caméra/ }))
    await waitFor(async () => expect((await db.workouts.get('w1'))?.camera).toBe(true))
  })

  it.each(['#/workouts/nope', '#/workouts/nope/edit', '#/workouts/nope/run'])('explains that %s does not exist', async (hash) => {
    open(hash)
    expect(await screen.findByText('Cette séance n’existe plus.')).toBeInTheDocument()
    await click('Retour')
    await waitFor(() => expect(window.location.hash).not.toBe(hash))
  })
})

describe('exercise library', () => {
  it('lists every exercise, filters them and opens a demonstration', async () => {
    open('#/library')
    await findHeading('Exercices')
    const rows = () => within(screen.getByTestId('library')).getAllByRole('button')
    expect(rows()).toHaveLength(LIBRARY_IDS.length)
    await click('Étirements')
    expect(rows()).toHaveLength(7)
    await userEvent.type(screen.getByRole('searchbox'), 'ETIREMENT DU PSO')
    expect(rows()).toHaveLength(1)
    await click(/Étirement du psoas/)

    await findHeading('Étirement du psoas')
    expect(screen.getByRole('img', { name: 'Démonstration : Étirement du psoas' })).toBeInTheDocument()
    expect(screen.getByText(/change de côté à mi-temps/)).toBeInTheDocument()
    expect(screen.getByText('Se fait sans la caméra')).toBeInTheDocument()
    const video = new URL(screen.getByRole('link', { name: /YouTube/ }).getAttribute('href')!)
    expect(video.origin).toBe('https://www.youtube.com')
    expect(video.searchParams.get('search_query')).toContain('Étirement du psoas')
    await click('Retour')
    await findHeading('Exercices')
  })

  it('says when nothing matches', async () => {
    open('#/library')
    await userEvent.type(await screen.findByRole('searchbox'), 'curling')
    expect(screen.getByText('Aucun exercice trouvé.')).toBeInTheDocument()
  })
})
