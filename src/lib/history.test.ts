import { describe, expect, it } from 'vitest'
import type { SetRecord } from './db'
import {
  addDays,
  formatSets,
  groupWorkouts,
  lastWorkout,
  records,
  relativeDay,
  startOfDay,
  startOfWeek,
  todayTotals,
  weekTotals,
} from './history'

// Sunday 6 December 2026, 12:35 local time.
const NOW = new Date(2026, 11, 6, 12, 35).getTime()
const at = (day: number, hour = 10) => new Date(2026, 11, day, hour).getTime()

let nextId = 1
const set = (overrides: Partial<SetRecord>): SetRecord => ({
  id: nextId++,
  sessionId: 'a',
  exercise: 'pushup',
  date: NOW,
  reps: 10,
  rejected: 0,
  durationMs: 30_000,
  avgDepth: 85,
  ...overrides,
})

describe('date helpers', () => {
  it('computes local midnight', () => {
    expect(new Date(startOfDay(NOW)).getHours()).toBe(0)
    expect(new Date(startOfDay(NOW)).getDate()).toBe(6)
  })

  it('starts weeks on Monday, including when today is Sunday', () => {
    const monday = new Date(startOfWeek(NOW))
    expect(monday.getDay()).toBe(1)
    expect(monday.getDate()).toBe(30) // Monday 30 November 2026
    expect(new Date(startOfWeek(at(7))).getDate()).toBe(7) // a Monday is its own week start
  })

  it('adds days in local time', () => {
    // 30 November + 2 days = 2 December.
    expect(new Date(addDays(new Date(2026, 10, 30).getTime(), 2)).getDate()).toBe(2)
  })

  it('describes recent days', () => {
    expect(relativeDay(at(6, 1), NOW)).toBe('today')
    expect(relativeDay(at(5, 23), NOW)).toBe('yesterday')
    expect(relativeDay(at(3), NOW)).toBeNull()
  })
})

describe('aggregations', () => {
  const sets = [
    set({ date: at(6, 9), reps: 20 }),
    set({ date: at(6, 9), reps: 18 }),
    set({ date: at(6, 11), exercise: 'pullup', reps: 6, sessionId: 'b' }),
    set({ date: at(5), exercise: 'situp', reps: 25, sessionId: 'c' }),
    set({ date: at(1), reps: 15, sessionId: 'd' }),
    set({ date: new Date(2026, 10, 28, 10).getTime(), reps: 99, sessionId: 'old' }), // previous week
  ]

  it('totals today per exercise', () => {
    expect(todayTotals(sets, NOW)).toEqual({ pushup: 38, situp: 0, pullup: 6, jumpingjack: 0 })
  })

  it('builds the 7 bars of the current week', () => {
    const week = weekTotals(sets, NOW)
    expect(week).toHaveLength(7)
    expect(week.map((d) => d.total)).toEqual([0, 15, 0, 0, 0, 25, 44])
    expect(week.filter((d) => d.isToday)).toHaveLength(1)
    expect(week[6].isToday).toBe(true)
  })

  it('groups sets by workout and exercise, newest first', () => {
    const groups = groupWorkouts(sets)
    expect(groups[0]).toMatchObject({ sessionId: 'b', exercise: 'pullup', reps: [6] })
    expect(groups[1]).toMatchObject({ sessionId: 'a', exercise: 'pushup', reps: [20, 18] })
    expect(groups[1].ids).toHaveLength(2)
  })

  it('finds the last workout of an exercise', () => {
    expect(lastWorkout(sets, 'pushup')?.reps).toEqual([20, 18])
    expect(lastWorkout([], 'pushup')).toBeNull()
  })

  it('finds the best set of each exercise', () => {
    expect(records(sets)).toEqual({ pushup: 99, situp: 25, pullup: 6, jumpingjack: 0 })
    expect(records([])).toEqual({ pushup: 0, situp: 0, pullup: 0, jumpingjack: 0 })
  })
})

describe('formatSets', () => {
  it.each([
    [[20, 20, 20], '3 × 20'],
    [[12], '1 × 12'],
    [[20, 18, 15], '20 + 18 + 15'],
    [[], '0'],
  ])('formats %j as "%s"', (reps, text) => {
    expect(formatSets(reps)).toBe(text)
  })
})
