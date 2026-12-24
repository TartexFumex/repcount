/**
 * Demonstration of a library exercise: animated where it is the main picture
 * of the screen, still in lists (and for people who asked for less motion).
 */
import { useEffect, useState } from 'react'
import type { LibraryId } from '../lib/library'
import { isStill, moveFigure, stillFigure } from '../lib/moves'
import { FigureDrawing } from './ExerciseFigure'

/** 30 images per second are enough for these movements and halve the work of the phone. */
const FRAME_MS = 1000 / 30

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function useAnimationTime(running: boolean): number {
  const [time, setTime] = useState(0)
  useEffect(() => {
    if (!running) return
    let previous = performance.now()
    let frame = requestAnimationFrame(function loop(now) {
      const elapsed = now - previous
      if (elapsed >= FRAME_MS) {
        previous = now
        // After a hidden tab the animation goes on from where it was.
        setTime((t) => t + Math.min(elapsed, 100))
      }
      frame = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(frame)
  }, [running])
  return time
}

function AnimatedMove({ id, paused }: { id: LibraryId; paused: boolean }) {
  const time = useAnimationTime(!paused)
  return <FigureDrawing id={id} figure={moveFigure(id, time)} />
}

export function MoveFigure({ id, animated = false, paused = false }: { id: LibraryId; animated?: boolean; paused?: boolean }) {
  const [reduced] = useState(prefersReducedMotion)
  if (!animated || reduced || isStill(id)) return <FigureDrawing id={id} figure={stillFigure(id)} />
  return <AnimatedMove key={id} id={id} paused={paused} />
}
