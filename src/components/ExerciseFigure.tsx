/**
 * Illustration of an activity: an athlete holding the position, with the bar,
 * pole or parallettes it needs. Drawn as inline SVG from the poses in
 * lib/figures, so it is sharp at any size and works offline. Colours are CSS
 * variables set on `.figure`.
 */
import { useId } from 'react'
import type { ActivityId } from '../lib/activities'
import { FIGURES, limbPath, type Arm, type Figure, type Leg, type Point, type Prop } from '../lib/figures'

interface LimbProps {
  scale: number
  /** Limbs on the far side are darker. */
  far?: boolean
}

const shade = (name: string, far?: boolean) => `var(--${name}${far ? '-far' : ''})`

/** The point at `ratio` of the way from `a` to `b`. */
const between = (a: Point, b: Point, ratio: number): Point => [a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio]

function ArmShape({ arm, scale: s, far }: LimbProps & { arm: Arm }) {
  return (
    <g fill={shade('skin', far)}>
      <path d={limbPath(arm.shoulder, arm.elbow, 3.7 * s, 2.7 * s)} />
      <path d={limbPath(arm.elbow, arm.wrist, 2.8 * s, 1.9 * s)} />
      <circle cx={arm.wrist[0]} cy={arm.wrist[1]} r={2.5 * s} />
    </g>
  )
}

function LegShape({ leg, scale: s, far }: LimbProps & { leg: Leg }) {
  return (
    <>
      <g fill={shade('skin', far)}>
        <path d={limbPath(leg.hip, leg.knee, 4.9 * s, 3.3 * s)} />
        <path d={limbPath(leg.knee, leg.ankle, 3.4 * s, 2.1 * s)} />
      </g>
      <path fill={shade('shoe', far)} d={limbPath(leg.ankle, leg.toe, 2.7 * s, 2 * s)} />
      <path fill={shade('shorts', far)} d={limbPath(leg.hip, between(leg.hip, leg.knee, 0.55), 5.3 * s, 4.6 * s)} />
    </>
  )
}

function Torso({ figure: { view, near, far, scale: s } }: { figure: Figure }) {
  if (view === 'side') {
    const { shoulder } = near.arm
    const { hip } = near.leg
    const waist = between(shoulder, hip, 0.68)
    return (
      <>
        <path fill="var(--shorts)" d={limbPath(waist, hip, 4.6 * s, 5.3 * s)} />
        <path fill="var(--top)" d={limbPath(between(shoulder, hip, 0.1), waist, 6 * s, 4.7 * s)} />
      </>
    )
  }
  // Front view: a rounded trapezoid from the shoulders to the hips.
  const corners = (ratio: number) =>
    [between(near.arm.shoulder, near.leg.hip, ratio), between(far.arm.shoulder, far.leg.hip, ratio)] as const
  const quad = (from: number, to: number) => {
    const [a, b] = corners(from)
    const [d, c] = corners(to)
    return `M${a}L${b}L${c}L${d}Z`
  }
  return (
    <g strokeLinejoin="round" strokeWidth={5.6 * s}>
      <path fill="var(--shorts)" stroke="var(--shorts)" d={quad(0.75, 1)} />
      <path fill="var(--top)" stroke="var(--top)" d={quad(0.03, 0.7)} />
    </g>
  )
}

function Head({ figure: { head, face, near, far, scale: s } }: { figure: Figure }) {
  const clip = useId()
  const neck = between(near.arm.shoulder, far.arm.shoulder, face ? 0 : 0.5)
  // Unit vector from the neck to the top of the head.
  const length = Math.hypot(head[0] - neck[0], head[1] - neck[1])
  const up: Point = [(head[0] - neck[0]) / length, (head[1] - neck[1]) / length]
  const [fx, fy] = face ?? [0, 0]
  // The skin is a circle pushed down and towards the face: what is left is hair.
  const skin: Point = [head[0] + (fx * 2.6 - up[0] * 2.6) * s, head[1] + (fy * 2.6 - up[1] * 2.6) * s]
  return (
    <>
      <path fill="var(--skin)" d={limbPath(neck, head, 2.6 * s, 2.6 * s)} />
      <clipPath id={clip}>
        <circle cx={head[0]} cy={head[1]} r={5.8 * s} />
      </clipPath>
      <circle cx={head[0]} cy={head[1]} r={5.8 * s} fill="var(--hair)" />
      <circle cx={skin[0]} cy={skin[1]} r={5.6 * s} fill="var(--skin)" clipPath={`url(#${clip})`} />
    </>
  )
}

function PropShape({ prop }: { prop: Prop }) {
  switch (prop.kind) {
    case 'floor':
      return <path d={`M6 ${prop.y}H94`} strokeWidth="2.4" />
    case 'bar':
      return <path d={`M${prop.from}L${prop.to}`} strokeWidth="3.4" />
    case 'pole':
      return <path d={`M${prop.x} 5V95`} strokeWidth="4.4" />
    case 'parallettes': {
      const [x, y] = prop.at
      return (
        <>
          <path d={`M6 ${prop.floor}H94`} strokeWidth="2.4" />
          <path d={`M${x - 10} ${y}H${x + 10}M${x - 7} ${y}V${prop.floor}M${x + 7} ${y}V${prop.floor}`} strokeWidth="3" />
        </>
      )
    }
    case 'wall':
      return <path d={`M${prop.x} 10V91`} strokeWidth="3" />
    case 'box':
      return <rect x={prop.x} y={prop.y} width={prop.w} height={91.5 - prop.y} rx="2" strokeWidth="2.4" />
    case 'post':
      return (
        <>
          <path d={`M${prop.x} ${prop.y}V91`} strokeWidth="1.6" />
          <circle cx={prop.x} cy={prop.y} r="2" strokeWidth="2" />
        </>
      )
    case 'rack': {
      const [left, right, foot] = [prop.x, prop.x + prop.w, prop.floor ?? 91]
      return <path d={`M${left} ${prop.y}H${right}M${left + 4} ${prop.y}V${foot}M${right - 4} ${prop.y}V${foot}`} strokeWidth="3" />
    }
  }
}

export function ExerciseFigure({ id }: { id: ActivityId }) {
  return <FigureDrawing id={id} figure={FIGURES[id]} />
}

/** Draws any figure: a still picture of lib/figures or an instant of a move of lib/moves. */
export function FigureDrawing({ id, figure }: { id: string; figure: Figure }) {
  const { near, far, scale } = figure
  // Seen from the front, both sides are equally close and get the same light.
  const shaded = figure.view === 'side'
  return (
    <svg className="figure" viewBox="0 0 100 100" aria-hidden="true" data-figure={id}>
      <g fill="none" stroke="var(--prop)" strokeLinecap="round">
        {figure.props.map((prop, i) => (
          <PropShape key={i} prop={prop} />
        ))}
      </g>
      <ArmShape arm={far.arm} scale={scale} far={shaded} />
      <LegShape leg={far.leg} scale={scale} far={shaded} />
      {!shaded && <ArmShape arm={near.arm} scale={scale} />}
      <LegShape leg={near.leg} scale={scale} />
      <Head figure={figure} />
      <Torso figure={figure} />
      {shaded && <ArmShape arm={near.arm} scale={scale} />}
    </svg>
  )
}
