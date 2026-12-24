import { describe, expect, it } from 'vitest'
import { cycle, jitter, jumpingJackPose, pullupPose, pushupPose, seededRandom, situpPose } from '../test/poses'
import type { ExerciseId } from './exercises'
import type { Landmark } from './landmarks'
import { SetEngine } from './setEngine'

const ASPECT = 16 / 9

/** Simulates a set: one pose per frame following a cosine movement. */
function simulate(
  engine: SetEngine,
  reps: number,
  makePose: (value: number) => Landmark[],
  range: { high: number; low: number; lows?: number[]; periodMs?: number },
  options: { noise?: number; seed?: number; counting?: boolean; dropEvery?: number; startAt?: number } = {},
) {
  const random = seededRandom(options.seed ?? 1)
  let frame = 0
  for (const [t, value] of cycle(reps, range)) {
    frame += 1
    const dropped = options.dropEvery !== undefined && frame % options.dropEvery === 0
    let pose: Landmark[] | null = dropped ? null : makePose(value)
    if (pose && options.noise) pose = jitter(pose, options.noise, random)
    engine.process(pose, (options.startAt ?? 0) + t, ASPECT, options.counting ?? true)
  }
  return engine
}

const MOVES: Record<ExerciseId, { pose: (v: number) => Landmark[]; high: number; low: number }> = {
  pushup: { pose: (v) => pushupPose(v), high: 170, low: 80 },
  situp: { pose: (v) => situpPose(v), high: 140, low: 55 },
  pullup: { pose: (v) => pullupPose(v), high: 172, low: 45 },
  // Signal = 180 - arm elevation; legs open as the arms go up.
  jumpingjack: { pose: (v) => jackFrame(180 - v), high: 165, low: 20 },
}

/** Jumping jack frame where the feet spread follows the arms. */
function jackFrame(elevation: number, legs = true) {
  const spread = legs ? 1 + (2 * Math.max(0, elevation - 15)) / 145 : 1
  return jumpingJackPose(elevation, spread, { aspect: ASPECT })
}

describe('SetEngine on synthetic videos', () => {
  it.each(Object.keys(MOVES) as ExerciseId[])('counts 10 clean %s repetitions', (id) => {
    const m = MOVES[id]
    const engine = simulate(new SetEngine(id), 10, m.pose, m)
    expect(engine.reps).toBe(10)
    expect(engine.events.every((e) => e.counted)).toBe(true)
  })

  it.each(Object.keys(MOVES) as ExerciseId[])('counts %s reliably despite landmark noise (20 seeds)', (id) => {
    const m = MOVES[id]
    for (let seed = 1; seed <= 20; seed++) {
      const engine = simulate(new SetEngine(id), 6, m.pose, m, { noise: 0.004, seed })
      expect(engine.reps, `${id} seed ${seed}`).toBe(6)
    }
  })

  it('survives dropped frames (no person detected on some frames)', () => {
    const m = MOVES.pushup
    const engine = simulate(new SetEngine('pushup'), 5, m.pose, m, { dropEvery: 4 })
    expect(engine.reps).toBe(5)
  })

  it('rejects shallow push-ups and keeps their depth', () => {
    const engine = simulate(new SetEngine('pushup'), 4, (v) => pushupPose(v), {
      high: 170,
      low: 80,
      lows: [80, 120, 85, 82],
    })
    expect(engine.reps).toBe(3)
    const rejected = engine.events.filter((e) => !e.counted)
    expect(rejected).toHaveLength(1)
    expect(rejected[0].reason).toBe('depth')
    expect(rejected[0].minValue).toBeGreaterThan(110)
  })

  it('rejects push-ups with sagging hips', () => {
    const engine = simulate(new SetEngine('pushup'), 3, (v) => pushupPose(v, 125), MOVES.pushup)
    expect(engine.reps).toBe(0)
    expect(engine.events.every((e) => e.reason === 'form')).toBe(true)
  })

  it('rejects jumping jacks done with the feet together', () => {
    const engine = simulate(new SetEngine('jumpingjack'), 4, (v) => jackFrame(180 - v, false), MOVES.jumpingjack)
    expect(engine.reps).toBe(0)
    expect(engine.events).toHaveLength(4)
  })

  it('rejects jumping jacks where the arms stay at shoulder height', () => {
    const engine = simulate(new SetEngine('jumpingjack'), 3, MOVES.jumpingjack.pose, { high: 165, low: 85 })
    expect(engine.reps).toBe(0)
  })

  it('counts fast jumping jacks (about 1.5 per second)', () => {
    const engine = simulate(new SetEngine('jumpingjack'), 15, MOVES.jumpingjack.pose, { ...MOVES.jumpingjack, periodMs: 650 })
    expect(engine.reps).toBe(15)
  })

  it('rejects pull-ups where the chin does not reach the bar', () => {
    const engine = simulate(new SetEngine('pullup'), 3, (v) => pullupPose(v, { headOffset: 0 }), {
      high: 172,
      low: 110,
    })
    expect(engine.reps).toBe(0)
  })

  it('measures but does not count while counting is off (setup, countdown)', () => {
    const engine = new SetEngine('pushup')
    const m = MOVES.pushup
    simulate(engine, 3, m.pose, m, { counting: false })
    expect(engine.reps).toBe(0)
    const r = engine.process(m.pose(150), 99_000, ASPECT, false)
    expect(r.smoothedValue).toBeGreaterThan(100)
  })

  it('does not complete after a pause a rep started before it', () => {
    const engine = new SetEngine('pushup')
    for (let t = 0; t <= 300; t += 33) engine.process(pushupPose(170), t, ASPECT)
    for (let t = 330; t <= 1000; t += 33) engine.process(pushupPose(80), t, ASPECT)
    engine.process(null, 1033, ASPECT, false) // paused, even with nobody in the frame
    for (let t = 5000; t <= 6000; t += 33) engine.process(pushupPose(170), t, ASPECT)
    expect(engine.events).toHaveLength(0)
  })

  it('applies a stricter level on the fly', () => {
    const engine = new SetEngine('pushup', 'easy')
    const range = { high: 170, low: 95 }
    simulate(engine, 2, MOVES.pushup.pose, range)
    expect(engine.reps).toBe(2) // 95° < 110° (easy)
    engine.setStrictness('strict')
    simulate(engine, 2, MOVES.pushup.pose, range, { startAt: 100_000 })
    expect(engine.reps).toBe(2) // 95° > 90° (strict): not counted
  })

  it('reports framing and detection state for the setup screen', () => {
    const engine = new SetEngine('pushup')
    const empty = engine.process(null, 0, ASPECT)
    expect(empty).toMatchObject({ personDetected: false, measurement: null, reps: 0, phase: 'rest' })
    expect(empty.smoothedValue).toBeNaN()

    const partial = engine.process(pushupPose(170, 175, { hide: [11, 12, 13, 14, 15, 16] }), 33, ASPECT)
    expect(partial.personDetected).toBe(true)
    expect(partial.framing.ok).toBe(false)
    expect(partial.measurement).toBeNull()

    const ok = engine.process(pushupPose(170), 66, ASPECT)
    expect(ok.framing.ok).toBe(true)
    expect(ok.measurement?.value).toBeCloseTo(170, 0)
  })

  it('treats an empty landmark list as "nobody"', () => {
    expect(new SetEngine('situp').process([], 0, ASPECT).personDetected).toBe(false)
  })

  it('resets the smoothing after losing the person for a while', () => {
    const engine = new SetEngine('pushup')
    engine.process(pushupPose(170), 0, ASPECT)
    engine.process(pushupPose(170), 33, ASPECT)
    // Two seconds later the person is back in a very different position:
    // without a reset the filter would still output ~170°.
    const r = engine.process(pushupPose(90), 2033, ASPECT)
    expect(r.smoothedValue).toBeCloseTo(90, 0)
  })

  it('starts a new set from zero after reset', () => {
    const m = MOVES.situp
    const engine = simulate(new SetEngine('situp'), 3, m.pose, m)
    engine.reset()
    expect(engine.reps).toBe(0)
    expect(engine.events).toHaveLength(0)
    simulate(engine, 2, m.pose, m, { startAt: 50_000 })
    expect(engine.reps).toBe(2)
  })

  it('returns an event exactly on the frame a rep is completed', () => {
    const engine = new SetEngine('pushup')
    const events = cycle(2, MOVES.pushup)
      .map(([t, v]) => engine.process(pushupPose(v), t, ASPECT).event)
      .filter((e) => e !== null)
    expect(events.map((e) => e.count)).toEqual([1, 2])
  })
})
