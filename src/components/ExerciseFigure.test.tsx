import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ACTIVITY_IDS } from '../lib/activities'
import { ExerciseFigure } from './ExerciseFigure'

describe('ExerciseFigure', () => {
  it.each(ACTIVITY_IDS)('draws %s as a decorative image with valid paths', (id) => {
    const { container } = render(<ExerciseFigure id={id} />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).toHaveAttribute('data-figure', id)
    expect(svg?.querySelectorAll('path').length).toBeGreaterThan(10)
    expect(svg?.innerHTML).not.toMatch(/NaN|undefined/)
  })

  it('draws a different picture for each activity', () => {
    const pictures = ACTIVITY_IDS.map((id) => render(<ExerciseFigure id={id} />).container.querySelector('svg')?.innerHTML)
    expect(new Set(pictures).size).toBe(ACTIVITY_IDS.length)
  })
})
