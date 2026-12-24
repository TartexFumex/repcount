import { describe, expect, it } from 'vitest'
import { IdleWatch } from './idleWatch'

const QUIET = { secondsLeft: null, warn: false, endedAt: null }

describe('IdleWatch', () => {
  it('is not armed before the first activity', () => {
    const watch = new IdleWatch()
    watch.resume(0)
    expect(watch.check(1_000_000, 10)).toEqual(QUIET)
  })

  it('warns once per second at the end, then ends at the last activity', () => {
    const watch = new IdleWatch()
    watch.activity(5000)
    const warnings: number[] = []
    for (let t = 5000; t < 15_000; t += 33) {
      const s = watch.check(t, 10)
      expect(s.endedAt).toBeNull()
      if (s.warn) warnings.push(s.secondsLeft!)
    }
    expect(warnings).toEqual([3, 2, 1])
    expect(watch.check(15_000, 10).endedAt).toBe(5000)
  })

  it('starts over on a new activity or after a pause', () => {
    const watch = new IdleWatch()
    watch.activity(0)
    expect(watch.check(9000, 10).secondsLeft).toBe(1)
    watch.activity(9500)
    expect(watch.check(10_500, 10)).toEqual(QUIET)
    watch.resume(60_000)
    expect(watch.check(61_000, 10)).toEqual(QUIET)
    expect(watch.check(70_000, 10).endedAt).toBe(60_000)
  })

  it('never ends the set when the limit is 0, nor after a reset', () => {
    const watch = new IdleWatch()
    watch.activity(0)
    expect(watch.check(1_000_000, 0)).toEqual(QUIET)
    watch.reset()
    expect(watch.check(1_000_000, 10)).toEqual(QUIET)
  })
})
