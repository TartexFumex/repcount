import { act, screen, waitFor } from '@testing-library/react'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { db } from './lib/db'
import { DEFAULT_SETTINGS, loadSettings, STORAGE_KEY } from './lib/settings'

const withSettings = (patch: object) =>
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...DEFAULT_SETTINGS, ...patch }))

beforeEach(async () => {
  await db.sets.clear()
})

describe('App', () => {
  it('opens on the home screen in the chosen language', () => {
    withSettings({ language: 'fr' })
    render(<App />)
    expect(screen.getByRole('heading', { name: "Aujourd'hui" })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('fr')
  })

  it('follows the phone language by default (English here)', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
  })

  it('navigates between tabs through the URL hash', async () => {
    withSettings({ language: 'en' })
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: /History/ }))
    expect(window.location.hash).toBe('#/history')
    expect(screen.getByRole('heading', { name: 'History' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Settings/ }))
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Guide/ }))
    expect(screen.getByRole('heading', { name: 'Setup guide' })).toBeInTheDocument()
  })

  it('reacts to the browser back button (hash changes)', async () => {
    withSettings({ language: 'en' })
    render(<App />)
    act(() => {
      window.location.hash = '#/settings'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
  })

  it('switches the whole interface to English from the settings', async () => {
    withSettings({ language: 'fr' })
    window.location.hash = '#/settings'
    render(<App />)
    await userEvent.selectOptions(screen.getByLabelText('Langue'), 'en')
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Workouts/ })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
  })

  it('marks the guide as seen when it is opened', async () => {
    withSettings({ language: 'fr' })
    render(<App />)
    expect(screen.getByText(/Première fois/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Guide/ }))
    await waitFor(() => expect(loadSettings().guideSeen).toBe(true))
    await userEvent.click(screen.getByRole('button', { name: /Aujourd'hui/ }))
    expect(screen.queryByText(/Première fois/)).not.toBeInTheDocument()
  })

  it('opens the workout screen full screen, without the tab bar', async () => {
    withSettings({ language: 'en' })
    window.location.hash = '#/session/situp'
    render(<App />)
    expect(await screen.findByText('Sit-ups')).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    // jsdom is not a secure context: the camera explains why it cannot start.
    expect(await screen.findByRole('alert')).toHaveTextContent('secure (https)')
  })

  it('opens the timed screen for a street workout hold', async () => {
    withSettings({ language: 'en' })
    window.location.hash = '#/session/frontlever'
    render(<App />)
    expect(await screen.findByText('Front lever')).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('secure (https)')
  })

  it('falls back to home for unknown routes', () => {
    window.location.hash = '#/session/squat'
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument()
  })
})
