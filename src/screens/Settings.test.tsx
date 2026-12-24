import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, loadSettings } from '../lib/settings'
import { renderWithProviders } from '../test/render'
import { Settings } from './Settings'

describe('Settings', () => {
  it('shows the current values', () => {
    renderWithProviders(<Settings />)
    expect(screen.getByLabelText('Objectif par série')).toHaveValue(20)
    expect(screen.getByRole('switch', { name: 'Annonce vocale du compte' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Normale' })).toBeChecked()
    expect(screen.getByText('Pompes : coude sous 100°. Abdos : hanche sous 75°. Jumping jacks : bras au-dessus de 125°.')).toBeInTheDocument()
    expect(screen.getByText(/^Version \d+\.\d+\.\d+/)).toBeInTheDocument()
  })

  it('saves toggles immediately', async () => {
    renderWithProviders(<Settings />)
    await userEvent.click(screen.getByRole('switch', { name: 'Bip à chaque rep' }))
    expect(loadSettings().beep).toBe(false)
    expect(screen.getByRole('switch', { name: 'Bip à chaque rep' })).not.toBeChecked()
  })

  it('validates numbers', () => {
    renderWithProviders(<Settings />)
    const target = screen.getByLabelText('Objectif par série')
    fireEvent.change(target, { target: { value: '35' } })
    expect(loadSettings().target).toBe(35)
    fireEvent.change(target, { target: { value: '5000' } })
    expect(loadSettings().target).toBe(200)
    fireEvent.change(target, { target: { value: '' } })
    expect(loadSettings().target).toBe(200)
  })

  it('sets the hold target in seconds', () => {
    renderWithProviders(<Settings />)
    const input = screen.getByLabelText('Objectif de maintien (street workout)')
    expect(input).toHaveValue(30)
    fireEvent.change(input, { target: { value: '45' } })
    expect(loadSettings().holdTarget).toBe(45)
    fireEvent.change(input, { target: { value: '2' } })
    expect(loadSettings().holdTarget).toBe(5)
  })

  it('sets or disables the automatic end of a set', () => {
    renderWithProviders(<Settings />)
    const input = screen.getByLabelText(/Fin automatique/)
    expect(input).toHaveValue(10)
    fireEvent.change(input, { target: { value: '0' } })
    expect(loadSettings().autoFinish).toBe(0)
  })

  it('changes the strictness and explains it', async () => {
    renderWithProviders(<Settings />, { lang: 'en' })
    await userEvent.click(screen.getByRole('radio', { name: 'Strict' }))
    expect(loadSettings().strictness).toBe('strict')
    expect(screen.getByText('Push-ups: elbow below 90°. Sit-ups: hip below 65°. Jumping jacks: arms above 140°.')).toBeInTheDocument()
  })

  it('changes the language, model and camera', async () => {
    renderWithProviders(<Settings />)
    await userEvent.selectOptions(screen.getByLabelText('Langue'), 'en')
    await userEvent.selectOptions(screen.getByLabelText('Modèle IA'), 'full')
    await userEvent.selectOptions(screen.getByLabelText('Caméra'), 'environment')
    expect(loadSettings()).toMatchObject({ language: 'en', model: 'full', facingMode: 'environment' })
  })

  it('restores the defaults', async () => {
    renderWithProviders(<Settings />, { settings: { target: 50, voice: false, guideSeen: true } })
    await userEvent.click(screen.getByRole('button', { name: 'Rétablir les réglages par défaut' }))
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, guideSeen: true })
    expect(screen.getByLabelText('Objectif par série')).toHaveValue(20)
  })
})
