import { describe, expect, it } from 'vitest'
import type { SetRecord } from './db'
import {
  addDays,
  formatSets,
  groupByDay,
  groupWorkouts,
  lastActivity,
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
    expect(todayTotals(sets, NOW)).toMatchObject({ pushup: 38, situp: 0, pullup: 6, jumpingjack: 0, lsit: 0, planche: 0 })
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
    expect(records(sets)).toMatchObject({ pushup: 99, situp: 25, pullup: 6, jumpingjack: 0, frontlever: 0 })
    expect(Object.values(records([])).every((v) => v === 0)).toBe(true)
    expect(Object.keys(records([]))).toHaveLength(11)
  })
})

describe('holds', () => {
  const sets = [
    set({ date: at(6, 9), exercise: 'lsit', reps: 2, holdMs: 12_000, avgDepth: null }),
    set({ date: at(6, 9), exercise: 'lsit', reps: 1, holdMs: 18_000, avgDepth: null }),
    set({ date: at(5), exercise: 'lsit', reps: 1, holdMs: 25_000, avgDepth: null, sessionId: 'y' }),
    set({ date: at(6, 10), exercise: 'planche', reps: 3, holdMs: 4_000, avgDepth: null, sessionId: 'p' }),
    set({ date: at(6, 9), reps: 20 }),
  ]

  it("today's figure of a hold is its best time, not a sum", () => {
    const totals = todayTotals(sets, NOW)
    expect(totals.lsit).toBe(18_000)
    expect(totals.planche).toBe(4_000)
    expect(totals.pushup).toBe(20)
    expect(totals.frontlever).toBe(0)
  })

  it('holds stay out of the weekly reps chart', () => {
    expect(weekTotals(sets, NOW)[6].total).toBe(20)
  })

  it('records the longest hold', () => {
    expect(records(sets)).toMatchObject({ lsit: 25_000, planche: 4_000, pushup: 20 })
  })

  it('each planche stage keeps its own record', () => {
    const stages = [
      set({ exercise: 'tuckplanche', holdMs: 20_000, avgDepth: null }),
      set({ exercise: 'advtuckplanche', holdMs: 8_000, avgDepth: null }),
      set({ exercise: 'planche', holdMs: 2_000, avgDepth: null }),
    ]
    expect(records(stages)).toMatchObject({ tuckplanche: 20_000, advtuckplanche: 8_000, planche: 2_000 })
  })

  it('a hold set without holdMs counts as 0', () => {
    expect(records([set({ exercise: 'handstand', holdMs: undefined })]).handstand).toBe(0)
    expect(todayTotals([set({ exercise: 'handstand', holdMs: undefined })], NOW).handstand).toBe(0)
  })

  it('groups keep the hold time of each set', () => {
    const groups = groupWorkouts(sets)
    const lsitToday = groups.find((g) => g.exercise === 'lsit' && g.sessionId === 'a')
    expect(lsitToday?.holdMs).toEqual([12_000, 18_000])
    expect(groups.find((g) => g.exercise === 'pushup')?.holdMs).toEqual([])
    expect(lastWorkout(sets, 'lsit')?.holdMs).toEqual([12_000, 18_000])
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

describe('groupByDay', () => {
  it('splits the workouts by calendar day and keeps the most recent first', () => {
    const sets = [
      set({ sessionId: 'a', date: at(3) }),
      set({ sessionId: 'b', date: at(6, 8) }),
      set({ sessionId: 'c', exercise: 'situp', date: at(6, 11) }),
    ]
    const days = groupByDay(groupWorkouts(sets))
    expect(days.map((d) => d.day)).toEqual([startOfDay(at(6)), startOfDay(at(3))])
    expect(days[0].groups.map((g) => g.sessionId)).toEqual(['c', 'b'])
  })

  it('is empty without any workout', () => {
    expect(groupByDay([])).toEqual([])
  })
})

describe('lastActivity', () => {
  it('returns the activity of the most recent set, whatever the storage order', () => {
    expect(lastActivity([])).toBeNull()
    expect(lastActivity([set({ exercise: 'lsit', date: at(5) }), set({ exercise: 'pushup', date: at(4) })])).toBe('lsit')
  })
})
