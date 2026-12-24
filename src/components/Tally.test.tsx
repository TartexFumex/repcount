import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MAX_BOXES, Tally } from './Tally'

const boxes = (container: HTMLElement) => container.querySelectorAll('.tally > i')

describe('Tally', () => {
  it('fills one box per rep', () => {
    const { container } = render(<Tally value={14} target={20} />)
    expect(boxes(container)).toHaveLength(20)
    expect(container.querySelectorAll('.tally > i.on')).toHaveLength(14)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '14')
  })

  it('stays full, and valid for screen readers, beyond the target', () => {
    const { container } = render(<Tally value={25} target={20} />)
    expect(container.querySelectorAll('.tally > i.on')).toHaveLength(20)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '20')
  })

  it('switches to a plain bar when the boxes would be too thin', () => {
    const { container, rerender } = render(<Tally value={1} target={MAX_BOXES} />)
    expect(boxes(container)).toHaveLength(MAX_BOXES)
    rerender(<Tally value={50} target={100} />)
    expect(boxes(container)).toHaveLength(0)
    expect(container.querySelector<HTMLElement>('.progress i')?.style.width).toBe('50%')
  })
})
