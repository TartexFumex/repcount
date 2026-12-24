/**
 * Race bib, the visual signature of the app: a white sheet with a dark
 * title band and four pin holes (drawn in CSS). It carries the big number of
 * the screen: today's total, the running count or the result of a set.
 */
import type { ReactNode } from 'react'

export function Bib({ title, titleId, className, children }: { title: string; titleId?: string; className?: string; children: ReactNode }) {
  return (
    <div className={className ? `bib ${className}` : 'bib'}>
      <p className="bib-band" id={titleId}>
        {title}
      </p>
      {children}
    </div>
  )
}
