import { describe, expect, it } from 'vitest'
import { leverPose, lsitPose } from '../test/poses'
import { HoldEngine } from './holdEngine'

const ASPECT = 16 / 9

/** Runs `ms` of frames at 30 fps from `from`, returns the last result. */
function run(engine: HoldEngine, from: number, ms: number, pose: ReturnType<typeof lsitPose> | null, timing = true) {
  let last = engine.process(pose, from, ASPECT, timing)
  for (let t = from; t <= from + ms; t += 33) last = engine.process(pose, t, ASPECT, timing)
  return last
}

describe('HoldEngine', () => {
  it('times a held L-sit', () => {
    const engine = new HoldEngine('lsit')
    const r = run(engine, 0, 3000, lsitPose())
    expect(r.personDetected).toBe(true)
    expect(r.framing.ok).toBe(true)
    expect(r.check?.inPosition).toBe(true)
    expect(r.timer.holding).toBe(true)
    expect(r.timer.currentMs).toBeGreaterThan(2900)
  })

  it('emits an event when the hold ends', () => {
    const engine = new HoldEngine('lsit')
    run(engine, 0, 3000, lsitPose())
    const r = run(engine, 3033, 1000, lsitPose({ legDrop: 50 }))
    expect(r.check?.inPosition).toBe(false)
    expect(engine.events).toHaveLength(1)
    expect(engine.state.holds).toBe(1)
  })

  it('handles frames without a person', () => {
    const engine = new HoldEngine('frontlever')
    const r = engine.process(null, 0, ASPECT)
    expect(r).toMatchObject({ personDetected: false, check: null, event: null })
    expect(engine.process([], 10, ASPECT).personDetected).toBe(false)
  })

  it('a lost person ends the hold after the grace period', () => {
    const engine = new HoldEngine('frontlever')
    run(engine, 0, 3000, leverPose())
    run(engine, 3033, 1000, null)
    expect(engine.events).toHaveLength(1)
  })

  it('does not time when timing is off (setup / countdown)', () => {
    const engine = new HoldEngine('lsit')
    const r = run(engine, 0, 3000, lsitPose(), false)
    expect(r.check?.inPosition).toBe(true)
    expect(r.timer.holding).toBe(false)
    expect(run(engine, 3033, 500, null, false).event).toBeNull()
  })

  it.each([
    ['still in position', lsitPose()],
    ['out of the frame', null],
  ])('does not time a pause (%s)', (_name, posePaused) => {
    const engine = new HoldEngine('lsit')
    run(engine, 0, 3000, lsitPose())
    const paused = engine.process(posePaused, 3033, ASPECT, false)
    expect(paused.event?.durationMs).toBeGreaterThan(2900)
    expect(paused.timer.holding).toBe(false)
    run(engine, 3066, 60_000, posePaused, false)
    const back = run(engine, 63_100, 2000, lsitPose())
    expect(back.timer.currentMs).toBeLessThan(2100)
    expect(back.timer.bestMs).toBeLessThan(3100)
  })

  it('strictness can be changed live', () => {
    const engine = new HoldEngine('lsit', 'normal')
    const pose = lsitPose({ legDrop: 24 })
    expect(engine.process(pose, 0, ASPECT).check?.inPosition).toBe(false)
    engine.setStrictness('easy')
    expect(engine.process(pose, 33, ASPECT).check?.inPosition).toBe(true)
  })

  it('stop() closes the current hold, reset() clears', () => {
    const engine = new HoldEngine('planche')
    run(engine, 0, 2500, leverPose({ hands: 'below' }))
    expect(engine.stop()?.durationMs).toBeGreaterThan(2400)
    expect(engine.state.holds).toBe(1)
    engine.reset()
    expect(engine.state.holds).toBe(0)
    expect(engine.holdId).toBe('planche')
  })
})
