import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { computeSetStats } from '../lib/setStats'
import { renderWithProviders } from '../test/render'
import { SetSummary } from './SetSummary'
import { TabBar } from './TabBar'
import { UpdateBanner } from './UpdateBanner'

describe('TabBar', () => {
  it('shows the five tabs and marks the current one', () => {
    renderWithProviders(<TabBar current="history" onNavigate={() => {}} />)
    expect(screen.getAllByRole('button')).toHaveLength(5)
    expect(screen.getByRole('button', { name: /Historique/ })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: /Séances/ })).not.toHaveAttribute('aria-current')
  })

  it('navigates when a tab is tapped', async () => {
    const onNavigate = vi.fn()
    renderWithProviders(<TabBar current="home" onNavigate={onNavigate} />, { lang: 'en' })
    await userEvent.click(screen.getByRole('button', { name: /Settings/ }))
    expect(onNavigate).toHaveBeenCalledWith({ name: 'settings' })
  })
})

describe('UpdateBanner', () => {
  it('renders nothing when there is nothing to say', () => {
    const { container } = renderWithProviders(
      <UpdateBanner needRefresh={false} offlineJustReady={false} onUpdate={() => {}} onDismiss={() => {}} />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('offers to update to a new version', async () => {
    const onUpdate = vi.fn()
    renderWithProviders(<UpdateBanner needRefresh offlineJustReady={false} onUpdate={onUpdate} onDismiss={() => {}} />)
    expect(screen.getByRole('status')).toHaveTextContent('nouvelle version')
    await userEvent.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    expect(onUpdate).toHaveBeenCalled()
  })

  it('announces that offline mode is ready and can be dismissed', async () => {
    const onDismiss = vi.fn()
    renderWithProviders(
      <UpdateBanner needRefresh={false} offlineJustReady onUpdate={() => {}} onDismiss={onDismiss} />,
      { lang: 'en' },
    )
    expect(screen.getByRole('status')).toHaveTextContent('offline')
    expect(screen.queryByRole('button', { name: 'Update' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onDismiss).toHaveBeenCalled()
  })
})

describe('SetSummary', () => {
  const stats = computeSetStats(
    [
      { counted: true, count: 1, minValue: 82, durationMs: 2000, t: 0 },
      { counted: true, count: 2, minValue: 86, durationMs: 2600, t: 0 },
      { counted: false, reason: 'depth', count: 2, minValue: 118, durationMs: 1500, t: 0 },
      { counted: false, reason: 'form', count: 2, minValue: 85, durationMs: 1500, t: 0 },
    ],
    46_000,
  )
  const props = {
    exercise: 'pushup' as const,
    setNumber: 2,
    stats,
    target: 2,
    restSeconds: 90,
    onRest: vi.fn(),
    onNextNow: vi.fn(),
    onFinish: vi.fn(),
  }

  it('shows the reps, duration, pace, depth and rejections', () => {
    renderWithProviders(<SetSummary {...props} />)
    expect(screen.getByText('Série 2 · Pompes')).toBeInTheDocument()
    expect(screen.getByTestId('summary-reps')).toHaveTextContent('2')
    expect(screen.getByText('Objectif atteint')).toBeInTheDocument()
    expect(screen.getByText('0:46')).toBeInTheDocument()
    expect(screen.getByText('2,3 s')).toBeInTheDocument()
    expect(screen.getByText('84°')).toBeInTheDocument()
    expect(screen.getByTestId('summary-rejected')).toHaveTextContent('2')
    expect(screen.getByText(/amplitude insuffisante \(118°\), corps pas gainé × 1/)).toBeInTheDocument()
  })

  it('shows the target when it was missed', () => {
    renderWithProviders(<SetSummary {...props} target={20} />, { lang: 'en' })
    expect(screen.getByText('Target: 20')).toBeInTheDocument()
    expect(screen.getByText('Elbow at the lowest')).toBeInTheDocument()
  })

  it('offers a rest before the next set, or the next set directly', async () => {
    const { unmount } = renderWithProviders(<SetSummary {...props} />)
    await userEvent.click(screen.getByRole('button', { name: 'Repos 1:30, puis série 3' }))
    expect(props.onRest).toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Terminer la séance' }))
    expect(props.onFinish).toHaveBeenCalled()
    unmount()

    renderWithProviders(<SetSummary {...props} restSeconds={0} />)
    await userEvent.click(screen.getByRole('button', { name: 'Série suivante maintenant' }))
    expect(props.onNextNow).toHaveBeenCalled()
  })

  it('shows the arm elevation and a clear reason for jumping jacks', () => {
    const jackStats = computeSetStats(
      [
        { counted: true, count: 1, minValue: 30, durationMs: 900, t: 0 },
        { counted: false, reason: 'depth', count: 1, minValue: 70, durationMs: 900, t: 0 },
      ],
      5000,
    )
    renderWithProviders(<SetSummary {...props} exercise="jumpingjack" stats={jackStats} />)
    expect(screen.getByText('Bras au plus haut')).toBeInTheDocument()
    expect(screen.getByText('150°')).toBeInTheDocument() // 180 - 30
    expect(screen.getByText('Non comptées : bras ou jambes pas assez écartés × 1.')).toBeInTheDocument()
  })

  it('handles a set without any valid rep', () => {
    renderWithProviders(<SetSummary {...props} exercise="situp" stats={computeSetStats([], 3000)} />)
    expect(screen.getAllByText('–')).toHaveLength(2)
    expect(screen.getByText('Hanche au plus haut')).toBeInTheDocument()
  })
})
