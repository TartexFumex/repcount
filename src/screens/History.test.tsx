import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { renderWithProviders } from '../test/render'
import { History } from './History'

const NOW = new Date(2026, 11, 6, 12, 0).getTime()
const day = (d: number) => new Date(2026, 11, d, 9).getTime()

beforeEach(async () => {
  await Promise.all([db.sets.clear(), db.logs.clear(), db.workouts.clear()])
})
afterEach(() => vi.restoreAllMocks())

/** Text of each line of the records sheet. */
const recordLines = () => within(screen.getByTestId('records')).getAllByRole('listitem').map((li) => li.textContent)

async function seed() {
  await db.sets.bulkAdd([
    { sessionId: 'a', exercise: 'pushup', date: day(6), reps: 20, rejected: 0, durationMs: 1, avgDepth: 80 },
    { sessionId: 'a', exercise: 'pushup', date: day(6) + 1, reps: 18, rejected: 1, durationMs: 1, avgDepth: 82 },
    { sessionId: 'b', exercise: 'situp', date: day(3), reps: 25, rejected: 0, durationMs: 1, avgDepth: 60 },
  ])
}

describe('History', () => {
  it('shows an empty state', async () => {
    renderWithProviders(<History now={NOW} />)
    expect(await screen.findByText(/Aucune séance/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Cette semaine · 0 rep' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Exporter (JSON)' })).toBeDisabled()
  })

  it('shows the week total, records and workouts', async () => {
    await seed()
    renderWithProviders(<History now={NOW} />)
    expect(await screen.findByText('20 + 18')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Cette semaine · 63 reps' })).toBeInTheDocument()
    expect(screen.getByTestId('week-total')).toHaveTextContent('63')
    expect(recordLines()).toEqual(['Pompesd’affilée20', 'Abdosd’affilée25'])
    expect(screen.getByText('1 × 25')).toBeInTheDocument()
  })

  it('shows hold times instead of reps for street workout', async () => {
    await db.sets.bulkAdd([
      { sessionId: 'h', exercise: 'lsit', date: day(6), reps: 2, rejected: 0, durationMs: 1, avgDepth: null, holdMs: 12_400 },
      { sessionId: 'h', exercise: 'lsit', date: day(6) + 1, reps: 1, rejected: 0, durationMs: 1, avgDepth: null, holdMs: 65_000 },
      { sessionId: 'a', exercise: 'pushup', date: day(6), reps: 10, rejected: 0, durationMs: 1, avgDepth: 80 },
    ])
    renderWithProviders(<History now={NOW} />)
    expect(await screen.findByText('12 s + 1:05')).toBeInTheDocument()
    expect(recordLines()).toEqual(['Pompesd’affilée10', 'L-sit1:05'])
    // Holds are not reps: the week total only counts the push-ups.
    expect(screen.getByRole('img', { name: 'Cette semaine · 10 reps' })).toBeInTheDocument()
  })

  it('shows a separate record for each planche stage', async () => {
    await db.sets.bulkAdd([
      { sessionId: 'p', exercise: 'tuckplanche', date: day(6), reps: 1, rejected: 0, durationMs: 1, avgDepth: null, holdMs: 21_000 },
      { sessionId: 'p', exercise: 'advtuckplanche', date: day(6), reps: 1, rejected: 0, durationMs: 1, avgDepth: null, holdMs: 7_000 },
    ])
    renderWithProviders(<History now={NOW} />)
    await screen.findByTestId('records')
    expect(recordLines()).toEqual(['Planche tuck21 s', 'Planche advanced tuck7 s'])
  })

  it('groups the workouts by day, most recent first', async () => {
    await seed()
    renderWithProviders(<History now={NOW} />)
    await screen.findByText('20 + 18')
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titles).toEqual(['Tes records', "aujourd'hui", 'jeudi 3 déc.'])
  })

  it('deletes a workout', async () => {
    await seed()
    renderWithProviders(<History now={NOW} />, { lang: 'en' })
    await screen.findByText('20 + 18')
    await userEvent.click(screen.getAllByRole('button', { name: /^Delete Push-ups/ })[0])
    await waitFor(() => expect(screen.queryByText('20 + 18')).not.toBeInTheDocument())
    expect(await db.sets.count()).toBe(1)
  })

  it('exports the history as a JSON file', async () => {
    await seed()
    const createObjectURL = vi.fn(() => 'blob:x')
    const revokeObjectURL = vi.fn()
    Object.assign(URL, { createObjectURL, revokeObjectURL })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    renderWithProviders(<History now={NOW} />, { lang: 'en' })
    await screen.findByText('20 + 18')
    await userEvent.click(screen.getByRole('button', { name: 'Export (JSON)' }))
    expect(createObjectURL).toHaveBeenCalled()
    expect(click).toHaveBeenCalled()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:x')
  })

  it('imports a valid export and reports invalid files', async () => {
    renderWithProviders(<History now={NOW} />, { lang: 'en' })
    const input = screen.getByTestId('import-input')
    const file = (content: string) => new File([content], 'h.json', { type: 'application/json' })
    const valid = JSON.stringify({
      app: 'repcount',
      version: 1,
      sets: [{ sessionId: 'z', exercise: 'pullup', date: day(5), reps: 7, rejected: 0, durationMs: 1, avgDepth: null }],
    })
    fireEvent.change(input, { target: { files: [file(valid)] } })
    expect(await screen.findByText('1 set imported.')).toBeInTheDocument()
    expect(await screen.findByText('1 × 7')).toBeInTheDocument()

    fireEvent.change(input, { target: { files: [file('{"hello":1}')] } })
    expect(await screen.findByText('This file is not a valid RepCount export.')).toBeInTheDocument()
  })

  it('lists the custom workouts done, and deletes one', async () => {
    await db.logs.bulkAdd([
      { name: 'Matin', date: day(6), durationMs: 14 * 60_000, planned: 9, done: [{ exercise: 'squat', unit: 'reps', amount: 15, rest: 0 }] },
      { name: 'Soir', date: day(5), durationMs: 1000, planned: 1, done: [{ exercise: 'plank', unit: 'seconds', amount: 40, rest: 0 }] },
    ])
    renderWithProviders(<History now={NOW} />)
    const lines = () => within(screen.getByTestId('workout-logs')).getAllByRole('listitem').map((li) => li.textContent)
    await screen.findByText('Matin')
    expect(lines()).toEqual(["Matin1/9 exercices, 14 minaujourd'hui", 'Soir1/1 exercices, 1 minhier'])
    // Declared reps are not added to the counted ones.
    expect(screen.getByTestId('week-total')).toHaveTextContent('0')
    expect(screen.queryByText(/Aucune séance pour le moment/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Supprimer Matin/ }))
    await waitFor(() => expect(lines()).toHaveLength(1))
  })

  it('imports custom workouts with the sets', async () => {
    renderWithProviders(<History now={NOW} />)
    const workout = { id: 'x', name: 'A', rounds: 1, roundRest: 0, camera: false, createdAt: 1, steps: [{ exercise: 'squat', unit: 'reps', amount: 5, rest: 0 }] }
    const content = JSON.stringify({ app: 'repcount', version: 1, sets: [], workouts: [workout] })
    fireEvent.change(screen.getByTestId('import-input'), { target: { files: [new File([content], 'h.json')] } })
    expect(await screen.findByText(/1 séance importée\./)).toBeInTheDocument()
    expect(await db.workouts.toArray()).toEqual([workout])
    await waitFor(() => expect(screen.getByRole('button', { name: 'Exporter (JSON)' })).toBeEnabled())
  })
})
