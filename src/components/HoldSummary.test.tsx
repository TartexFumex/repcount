import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../test/render'
import { HoldSummary } from './HoldSummary'

const base = () => ({
  hold: 'lsit' as const,
  setNumber: 1,
  stats: { bestMs: 32_400, totalMs: 47_000, holds: 2, durationMs: 75_000 },
  target: 30,
  restSeconds: 90,
  onRest: vi.fn(),
  onNextNow: vi.fn(),
  onFinish: vi.fn(),
})

describe('HoldSummary', () => {
  it('shows the best hold, the total time and the number of holds', () => {
    renderWithProviders(<HoldSummary {...base()} />)
    expect(screen.getByText('Série 1 · L-sit')).toBeInTheDocument()
    expect(screen.getByTestId('summary-hold')).toHaveTextContent('32 s')
    expect(screen.getByText('Objectif atteint')).toBeInTheDocument()
    expect(screen.getByText('47 s')).toBeInTheDocument()
    expect(screen.getByTestId('summary-holds')).toHaveTextContent('2')
    expect(screen.queryByText(/Aucun maintien/)).not.toBeInTheDocument()
  })

  it('reminds the target when it is not reached', () => {
    const props = base()
    renderWithProviders(<HoldSummary {...props} stats={{ ...props.stats, bestMs: 12_000 }} target={60} />, { lang: 'en' })
    expect(screen.getByTestId('summary-hold')).toHaveTextContent('12 s')
    expect(screen.getByText('Target 1:00')).toBeInTheDocument()
  })

  it('explains an empty set', () => {
    const props = base()
    renderWithProviders(<HoldSummary {...props} stats={{ bestMs: 0, totalMs: 0, holds: 0, durationMs: 9000 }} />)
    expect(screen.getByText("Aucun maintien d'au moins 1 s n'a été détecté.")).toBeInTheDocument()
  })

  it('offers the rest, or the next set right away when rest is disabled', async () => {
    const props = base()
    const { unmount } = renderWithProviders(<HoldSummary {...props} />)
    await userEvent.click(screen.getByRole('button', { name: 'Repos 1:30, puis série 2' }))
    expect(props.onRest).toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Terminer la séance' }))
    expect(props.onFinish).toHaveBeenCalled()
    unmount()
    renderWithProviders(<HoldSummary {...props} restSeconds={0} />)
    await userEvent.click(screen.getByRole('button', { name: /Série suivante/ }))
    expect(props.onNextNow).toHaveBeenCalled()
  })
})
