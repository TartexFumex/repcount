import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../test/render'
import { HOLD_IDS } from '../lib/activities'
import { Guide } from './Guide'

describe('Guide', () => {
  it('explains installation, camera permission, placement, tips and privacy (FR)', () => {
    renderWithProviders(<Guide />)
    expect(screen.getByRole('heading', { level: 1, name: 'Guide de mise en place' })).toBeInTheDocument()
    const sections = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(sections).toEqual([
      "Installer l'appli",
      'Autoriser la caméra',
      'Placer le téléphone',
      "Déroulement d'une série",
      'Conseils pour un comptage fiable',
      'Tes propres séances',
      'Confidentialité',
    ])
    expect(screen.getByText(/Android \(Chrome\)/)).toBeInTheDocument()
    for (const name of ['Pompes', 'Abdos', 'Tractions', 'Jumping jacks']) expect(screen.getByText(name)).toBeInTheDocument()
    expect(screen.getByText('Street workout')).toBeInTheDocument()
    expect(screen.getByText(/Drapeau : de face/)).toBeInTheDocument()
  })

  it('shows one named picture per street workout hold', () => {
    renderWithProviders(<Guide />)
    const items = within(screen.getByTestId('hold-gallery')).getAllByRole('listitem')
    expect(items.map((li) => li.querySelector('svg')?.getAttribute('data-figure'))).toEqual([...HOLD_IDS])
    expect(items[0]).toHaveTextContent('L-sit')
  })

  it('is available in English', () => {
    renderWithProviders(<Guide />, { lang: 'en' })
    expect(screen.getByRole('heading', { level: 1, name: 'Setup guide' })).toBeInTheDocument()
    expect(screen.getByText(/Video never leaves the phone/)).toBeInTheDocument()
  })
})
