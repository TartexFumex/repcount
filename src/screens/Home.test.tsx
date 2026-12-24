import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { renderWithProviders } from '../test/render'
import { Home } from './Home'

const NOW = new Date(2026, 11, 6, 12, 0).getTime()
const day = (d: number, h = 9) => new Date(2026, 11, d, h).getTime()

beforeEach(async () => {
  await db.sets.clear()
})

describe('Home', () => {
  it('lists the four exercises and seven holds on a fresh install', async () => {
    renderWithProviders(<Home offlineReady={false} onNavigate={() => {}} now={NOW} />)
    expect(screen.getByRole('heading', { name: "Aujourd'hui" })).toBeInTheDocument()
    for (const name of ['Pompes', 'Abdos', 'Tractions', 'Jumping jacks']) expect(screen.getByText(name)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Démarrer : / })).toHaveLength(11)
    // Push-ups get the big bib until something has been done.
    expect(screen.getByRole('button', { name: 'Démarrer : Pompes' })).toHaveClass('hero')
    expect(screen.getByText('Pas encore fait')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Street workout' })).toBeInTheDocument()
    for (const name of ['L-sit', 'Front lever', 'Planche tuck', 'Planche advanced tuck', 'Planche complète']) expect(screen.getByText(name)).toBeInTheDocument()
    expect(screen.getByTestId('today-lsit')).toHaveTextContent('–')
    expect(screen.getByText('Préparation du mode hors ligne…')).toBeInTheDocument()
  })

  it("shows today's totals and the last workout", async () => {
    await db.sets.bulkAdd([
      { sessionId: 'a', exercise: 'pushup', date: day(6), reps: 20, rejected: 0, durationMs: 1, avgDepth: 80 },
      { sessionId: 'a', exercise: 'pushup', date: day(6), reps: 20, rejected: 0, durationMs: 1, avgDepth: 80 },
      { sessionId: 'b', exercise: 'pullup', date: day(5), reps: 6, rejected: 0, durationMs: 1, avgDepth: 60 },
    ])
    renderWithProviders(<Home offlineReady onNavigate={() => {}} now={NOW} />)
    expect(await screen.findByText("Dernière : 2 × 20, aujourd'hui")).toBeInTheDocument()
    expect(screen.getByTestId('today-pushup')).toHaveTextContent('40')
    expect(screen.getByTestId('today-pullup')).toHaveTextContent('0')
    expect(screen.getByText('Prêt hors ligne')).toBeInTheDocument()
  })

  it('gives the big bib to the last activity done, without listing it twice', async () => {
    await db.sets.bulkAdd([
      { sessionId: 'a', exercise: 'pushup', date: day(5), reps: 20, rejected: 0, durationMs: 1, avgDepth: 80 },
      { sessionId: 'b', exercise: 'pullup', date: day(5, 10), reps: 6, rejected: 0, durationMs: 1, avgDepth: 60 },
    ])
    renderWithProviders(<Home offlineReady onNavigate={() => {}} now={NOW} />)
    expect(await screen.findByText('Dernière : 1 × 6, hier')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Démarrer : Tractions' })).toHaveClass('hero')
    expect(screen.getByRole('button', { name: 'Démarrer : Pompes' })).not.toHaveClass('hero')
    expect(screen.getAllByRole('button', { name: /^Démarrer : / })).toHaveLength(11)
  })

  it('starts a workout when an exercise is tapped', async () => {
    const onNavigate = vi.fn()
    renderWithProviders(<Home offlineReady onNavigate={onNavigate} now={NOW} />, { lang: 'en' })
    await userEvent.click(screen.getByRole('button', { name: 'Start Pull-ups' }))
    expect(onNavigate).toHaveBeenCalledWith({ name: 'session', exercise: 'pullup' })
  })

  it('invites first-time users to read the guide, once', async () => {
    const onNavigate = vi.fn()
    renderWithProviders(<Home offlineReady onNavigate={onNavigate} now={NOW} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir le guide' }))
    expect(onNavigate).toHaveBeenCalledWith({ name: 'guide' })
    expect(screen.queryByRole('button', { name: 'Ouvrir le guide' })).not.toBeInTheDocument()
  })

  it('invites the user to install the app when the browser allows it', () => {
    renderWithProviders(<Home offlineReady onNavigate={() => {}} now={NOW} />)
    act(() => {
      window.dispatchEvent(
        Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
          prompt: async () => {},
          userChoice: Promise.resolve({ outcome: 'accepted' }),
        }),
      )
    })
    expect(screen.getByRole('heading', { name: 'Installer RepCount' })).toBeInTheDocument()
  })

  it('hides the guide invitation once seen', () => {
    renderWithProviders(<Home offlineReady onNavigate={() => {}} now={NOW} />, { settings: { guideSeen: true } })
    expect(screen.queryByText(/Première fois/)).not.toBeInTheDocument()
  })

  it("shows today's best hold time and the last hold", async () => {
    await db.sets.bulkAdd([
      { sessionId: 'a', exercise: 'lsit', date: day(6), reps: 2, rejected: 0, durationMs: 1, avgDepth: null, holdMs: 18_300 },
      { sessionId: 'a', exercise: 'lsit', date: day(6), reps: 1, rejected: 0, durationMs: 1, avgDepth: null, holdMs: 9_000 },
      { sessionId: 'b', exercise: 'handstand', date: day(5), reps: 1, rejected: 0, durationMs: 1, avgDepth: null, holdMs: 65_000 },
    ])
    renderWithProviders(<Home offlineReady onNavigate={() => {}} now={NOW} />)
    expect(await screen.findByText("Meilleur : 18 s, aujourd'hui")).toBeInTheDocument()
    expect(screen.getByTestId('today-lsit')).toHaveTextContent('18 s')
    expect(screen.getByTestId('today-handstand')).toHaveTextContent('–')
    // The big bib shows the hold; the four counted exercises stay below.
    expect(screen.getByRole('button', { name: 'Démarrer : L-sit' })).toHaveClass('hero')
    expect(within(screen.getByTestId('hold-cards')).getAllByRole('button')).toHaveLength(6)
  })

  it('starts a hold from its card', async () => {
    const onNavigate = vi.fn()
    renderWithProviders(<Home offlineReady onNavigate={onNavigate} now={NOW} />, { lang: 'en' })
    await userEvent.click(screen.getByRole('button', { name: /Front lever/ }))
    expect(onNavigate).toHaveBeenCalledWith({ name: 'session', exercise: 'frontlever' })
  })
})
