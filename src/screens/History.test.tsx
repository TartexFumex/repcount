import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { renderWithProviders } from '../test/render'
import { History } from './History'

const NOW = new Date(2026, 11, 6, 12, 0).getTime()
const day = (d: number) => new Date(2026, 11, d, 9).getTime()

beforeEach(async () => {
  await db.sets.clear()
})
afterEach(() => vi.restoreAllMocks())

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
    expect(screen.getByText('Cette semaine · 0 rep')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Exporter (JSON)' })).toBeDisabled()
  })

  it('shows the week total, records and workouts', async () => {
    await seed()
    renderWithProviders(<History now={NOW} />)
    expect(await screen.findByText('20 + 18')).toBeInTheDocument()
    expect(screen.getByText('Cette semaine · 63 reps')).toBeInTheDocument()
    expect(screen.getByText('Record Pompes : 20 d’affilée')).toBeInTheDocument()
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
    expect(screen.getByText('Record L-sit : 1:05')).toBeInTheDocument()
    expect(screen.getByText('Record Pompes : 10 d’affilée')).toBeInTheDocument()
    // Holds are not reps: the week total only counts the push-ups.
    expect(screen.getByText('Cette semaine · 10 reps')).toBeInTheDocument()
  })

  it('shows a separate record for each planche stage', async () => {
    await db.sets.bulkAdd([
      { sessionId: 'p', exercise: 'tuckplanche', date: day(6), reps: 1, rejected: 0, durationMs: 1, avgDepth: null, holdMs: 21_000 },
      { sessionId: 'p', exercise: 'advtuckplanche', date: day(6), reps: 1, rejected: 0, durationMs: 1, avgDepth: null, holdMs: 7_000 },
    ])
    renderWithProviders(<History now={NOW} />)
    expect(await screen.findByText('Record Planche tuck : 21 s')).toBeInTheDocument()
    expect(screen.getByText('Record Planche advanced tuck : 7 s')).toBeInTheDocument()
    expect(screen.queryByText(/Record Planche complète/)).not.toBeInTheDocument()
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
})
