import { describe, expect, it } from 'vitest'
import { ACTIVITY_IDS, formatHold, isActivityId, isHold, zeroPerActivity } from './activities'
import { EXERCISE_IDS } from './exercises'
import { HOLD_IDS } from './holds/definitions'

describe('activities', () => {
  it('lists exercises then holds', () => {
    expect(ACTIVITY_IDS).toEqual([...EXERCISE_IDS, ...HOLD_IDS])
    expect(new Set(ACTIVITY_IDS).size).toBe(ACTIVITY_IDS.length)
  })

  it.each([
    ['pushup', true, false],
    ['jumpingjack', true, false],
    ['lsit', true, true],
    ['humanflag', true, true],
    ['squat', false, false],
    ['constructor', false, false],
  ])('%s: activity %s, hold %s', (id, activity, hold) => {
    expect(isActivityId(id)).toBe(activity)
    expect(isActivityId(id) && isHold(id)).toBe(hold)
  })

  it('zeroPerActivity has one zero per activity', () => {
    const zero = zeroPerActivity()
    expect(Object.keys(zero).toSorted()).toEqual([...ACTIVITY_IDS].toSorted())
    expect(Object.values(zero).every((v) => v === 0)).toBe(true)
  })

  it.each([
    [0, '0 s'],
    [999, '0 s'],
    [8_400, '8 s'],
    [45_000, '45 s'],
    [59_999, '59 s'],
    [60_000, '1:00'],
    [65_000, '1:05'],
    [600_000, '10:00'],
    [-500, '0 s'],
  ])('formatHold(%d) = %s', (ms, expected) => {
    expect(formatHold(ms)).toBe(expected)
  })
})
