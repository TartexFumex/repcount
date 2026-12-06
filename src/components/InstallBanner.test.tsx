import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useInstallPrompt } from '../hooks/useInstallPrompt'
import { loadSettings } from '../lib/settings'
import { renderWithProviders } from '../test/render'
import { InstallBanner } from './InstallBanner'

/** Renders the banner wired to the real hook, like the home screen does. */
function Harness({ now }: { now?: number }) {
  return <InstallBanner {...useInstallPrompt(now)} />
}

/** Simulates Chrome announcing that the app is installable. */
function firePrompt(outcome: 'accepted' | 'dismissed' = 'accepted') {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn(async () => {}),
    userChoice: Promise.resolve({ outcome }),
  })
  act(() => {
    window.dispatchEvent(event)
  })
  return event
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('InstallBanner', () => {
  it('stays hidden until the browser says the app is installable', () => {
    renderWithProviders(<Harness />)
    expect(screen.queryByRole('heading', { name: 'Installer RepCount' })).not.toBeInTheDocument()
  })

  it('shows the invitation and opens the native dialog', async () => {
    renderWithProviders(<Harness />)
    const event = firePrompt('accepted')
    expect(event.defaultPrevented).toBe(true) // the browser's own infobar is replaced
    expect(screen.getByRole('heading', { name: 'Installer RepCount' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Installer' }))
    expect(event.prompt).toHaveBeenCalled()
    expect(screen.queryByRole('heading', { name: 'Installer RepCount' })).not.toBeInTheDocument()
  })

  it('snoozes the invitation when the native dialog is refused', async () => {
    renderWithProviders(<Harness />, { lang: 'en' })
    firePrompt('dismissed')
    await userEvent.click(screen.getByRole('button', { name: 'Install' }))
    expect(loadSettings().installDismissedAt).toBeGreaterThan(0)
    expect(screen.queryByRole('heading', { name: 'Install RepCount' })).not.toBeInTheDocument()
  })

  it('"Not now" hides it and remembers the choice', async () => {
    renderWithProviders(<Harness />)
    firePrompt()
    await userEvent.click(screen.getByRole('button', { name: 'Plus tard' }))
    expect(screen.queryByRole('heading', { name: 'Installer RepCount' })).not.toBeInTheDocument()
    expect(loadSettings().installDismissedAt).toBeGreaterThan(0)
  })

  it('stays hidden after a recent "Not now"', () => {
    renderWithProviders(<Harness now={Date.now()} />, { settings: { installDismissedAt: Date.now() - 1000 } })
    firePrompt()
    expect(screen.queryByRole('heading', { name: 'Installer RepCount' })).not.toBeInTheDocument()
  })

  it('disappears when the app gets installed from the browser menu', () => {
    renderWithProviders(<Harness />)
    firePrompt()
    act(() => {
      window.dispatchEvent(new Event('appinstalled'))
    })
    expect(screen.queryByRole('heading', { name: 'Installer RepCount' })).not.toBeInTheDocument()
  })

  it('explains the manual steps on iPhone', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')
    renderWithProviders(<Harness />)
    expect(screen.getByText(/Sur iPhone : touche Partager/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Installer' })).not.toBeInTheDocument()
  })

  it('is not shown when the app already runs installed', () => {
    // jsdom has no matchMedia: provide one that reports the standalone mode.
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    renderWithProviders(<Harness />)
    firePrompt()
    expect(screen.queryByRole('heading', { name: 'Installer RepCount' })).not.toBeInTheDocument()
  })
})
