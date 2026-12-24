import { describe, expect, it } from 'vitest'
import { DEFAULT_HOLD_OPTIONS, HoldTimer } from './holdTimer'

/** Feeds `inPosition` frames at 30 fps from `from` to `to` (ms). */
function feed(timer: HoldTimer, from: number, to: number, inPosition: boolean) {
  const events = []
  for (let t = from; t <= to; t += 1000 / 30) {
    const e = timer.update(Math.round(t), inPosition)
    if (e) events.push(e)
  }
  return events
}

describe('HoldTimer', () => {
  it('uses sensible defaults', () => {
    expect(DEFAULT_HOLD_OPTIONS).toEqual({ confirmMs: 500, graceMs: 400, minHoldMs: 1000 })
  })

  it('starts idle', () => {
    const timer = new HoldTimer()
    expect(timer.state).toEqual({ holding: false, currentMs: 0, bestMs: 0, totalMs: 0, holds: 0 })
    expect(timer.events).toEqual([])
  })

  it('waits for confirmMs before timing, then backdates the start', () => {
    const timer = new HoldTimer()
    feed(timer, 0, 400, true)
    expect(timer.state.holding).toBe(false)
    feed(timer, 433, 600, true)
    expect(timer.state.holding).toBe(true)
    expect(timer.state.currentMs).toBeGreaterThanOrEqual(500) // counted from t = 0
  })

  it('records a hold when the position is lost for longer than the grace period', () => {
    const timer = new HoldTimer()
    feed(timer, 0, 5000, true)
    const events = feed(timer, 5033, 6000, false)
    expect(events).toHaveLength(1)
    expect(events[0].start).toBe(0)
    expect(events[0].end).toBeLessThanOrEqual(5000)
    expect(events[0].durationMs).toBeGreaterThan(4900)
    expect(timer.state).toMatchObject({ holding: false, currentMs: 0, holds: 1 })
    expect(timer.state.bestMs).toBe(events[0].durationMs)
  })

  it('ignores short detection losses', () => {
    const timer = new HoldTimer()
    feed(timer, 0, 2000, true)
    expect(feed(timer, 2033, 2300, false)).toEqual([]) // 300 ms < grace
    feed(timer, 2333, 4000, true)
    const events = feed(timer, 4033, 5000, false)
    expect(events).toHaveLength(1)
    expect(events[0].durationMs).toBeGreaterThan(3900)
  })

  it('does not time a body merely passing through the position', () => {
    const timer = new HoldTimer()
    feed(timer, 0, 300, true)
    expect(feed(timer, 333, 2000, false)).toEqual([])
    expect(timer.state.holds).toBe(0)
  })

  it('discards holds shorter than minHoldMs', () => {
    const timer = new HoldTimer({ minHoldMs: 2000 })
    feed(timer, 0, 1500, true)
    expect(feed(timer, 1533, 3000, false)).toEqual([])
    expect(timer.state.holds).toBe(0)
  })

  it('tracks best and total over several holds', () => {
    const timer = new HoldTimer()
    feed(timer, 0, 3000, true)
    feed(timer, 3033, 4000, false)
    feed(timer, 4033, 10_000, true)
    feed(timer, 10_033, 11_000, false)
    feed(timer, 11_033, 13_000, true)
    feed(timer, 13_033, 14_000, false)
    expect(timer.events).toHaveLength(3)
    const s = timer.state
    expect(s.holds).toBe(3)
    expect(s.bestMs).toBe(timer.events[1].durationMs)
    expect(s.totalMs).toBe(timer.events.reduce((sum, e) => sum + e.durationMs, 0))
  })

  it('includes the hold in progress in best and total', () => {
    const timer = new HoldTimer()
    feed(timer, 0, 2000, true)
    feed(timer, 2033, 3000, false)
    feed(timer, 3033, 8000, true)
    const s = timer.state
    expect(s.holding).toBe(true)
    expect(s.bestMs).toBe(s.currentMs)
    expect(s.totalMs).toBeGreaterThan(s.currentMs)
    expect(s.holds).toBe(1)
  })

  it('stop() closes the hold in progress', () => {
    const timer = new HoldTimer()
    feed(timer, 0, 4000, true)
    const event = timer.stop()
    expect(event?.durationMs).toBeGreaterThan(3900)
    expect(timer.state.holding).toBe(false)
    expect(timer.stop()).toBeNull()
  })

  it('stop() during the confirmation returns nothing', () => {
    const timer = new HoldTimer()
    feed(timer, 0, 300, true)
    expect(timer.stop()).toBeNull()
    expect(timer.events).toEqual([])
  })

  it('reset() forgets everything', () => {
    const timer = new HoldTimer()
    feed(timer, 0, 3000, true)
    timer.stop()
    timer.reset()
    expect(timer.state).toEqual({ holding: false, currentMs: 0, bestMs: 0, totalMs: 0, holds: 0 })
    expect(timer.events).toEqual([])
  })

  it('ends the hold when no frame arrives for a while (app in the background)', () => {
    const timer = new HoldTimer()
    feed(timer, 0, 3000, true)
    const event = timer.update(63_000, true)
    expect(event?.durationMs).toBeLessThanOrEqual(3000)
    expect(event?.durationMs).toBeGreaterThan(2900)
    expect(timer.state).toMatchObject({ holding: false, holds: 1 })
    feed(timer, 63_033, 65_000, true)
    expect(timer.state.currentMs).toBe(2000)
  })

  it('still times holds at 2 frames per second', () => {
    const timer = new HoldTimer()
    for (let t = 0; t <= 5000; t += 500) timer.update(t, true)
    expect(timer.state.currentMs).toBe(5000)
  })

  it('custom options are respected', () => {
    const timer = new HoldTimer({ confirmMs: 0, graceMs: 0, minHoldMs: 0 })
    timer.update(0, true)
    expect(timer.state.holding).toBe(true)
    timer.update(100, true)
    expect(timer.update(101, false)?.durationMs).toBe(100)
  })
})
