import { describe, expect, it } from 'vitest'
import { activeDuration, initialSession, sessionReducer, type SessionAction, type SessionState } from './sessionFlow'
import { computeSetStats } from './setStats'

const stats = computeSetStats([], 1000)
const apply = (state: SessionState, ...actions: SessionAction[]) => actions.reduce(sessionReducer, state)

describe('sessionReducer', () => {
  it('starts in setup, set 1', () => {
    expect(initialSession(5)).toMatchObject({ phase: 'setup', setNumber: 1, countdownSeconds: 5 })
  })

  it('counts down then starts the set', () => {
    let s = apply(initialSession(3), { type: 'ready', now: 0 })
    expect(s).toMatchObject({ phase: 'countdown', remaining: 3 })
    s = apply(s, { type: 'tick', now: 1000 }, { type: 'tick', now: 2000 })
    expect(s).toMatchObject({ phase: 'countdown', remaining: 1 })
    s = apply(s, { type: 'tick', now: 3000 })
    expect(s).toMatchObject({ phase: 'active', setStartedAt: 3000 })
  })

  it('starts immediately with a 0 s countdown', () => {
    expect(apply(initialSession(0), { type: 'ready', now: 42 })).toMatchObject({ phase: 'active', setStartedAt: 42 })
  })

  it('can cancel the countdown', () => {
    const s = apply(initialSession(5), { type: 'ready', now: 0 }, { type: 'cancel' })
    expect(s.phase).toBe('setup')
  })

  it('pauses, resumes and excludes the pause from the duration', () => {
    let s = apply(initialSession(0), { type: 'ready', now: 0 }, { type: 'pause', now: 10_000 })
    expect(s.phase).toBe('paused')
    expect(activeDuration(s, 15_000)).toBe(10_000)
    s = apply(s, { type: 'resume', now: 20_000 })
    expect(s).toMatchObject({ phase: 'active', pausedMs: 10_000, pausedAt: null })
    expect(activeDuration(s, 30_000)).toBe(20_000)
  })

  it('finishes a set from active or paused', () => {
    const active = apply(initialSession(0), { type: 'ready', now: 0 })
    expect(apply(active, { type: 'finish', stats }).phase).toBe('summary')
    const paused = apply(active, { type: 'pause', now: 1 })
    expect(apply(paused, { type: 'finish', stats })).toMatchObject({ phase: 'summary', lastStats: stats })
  })

  it('rests then counts down for the next set', () => {
    let s = apply(initialSession(2), { type: 'ready', now: 0 }, { type: 'tick', now: 1 }, { type: 'tick', now: 2 })
    s = apply(s, { type: 'finish', stats }, { type: 'rest', seconds: 2, now: 10 })
    expect(s).toMatchObject({ phase: 'rest', remaining: 2, setNumber: 2 })
    s = apply(s, { type: 'tick', now: 11 }, { type: 'tick', now: 12 })
    expect(s).toMatchObject({ phase: 'countdown', remaining: 2 })
  })

  it('can skip the rest', () => {
    const s = apply(
      initialSession(0),
      { type: 'ready', now: 0 },
      { type: 'finish', stats },
      { type: 'rest', seconds: 90, now: 5 },
      { type: 'skipRest', now: 6 },
    )
    expect(s).toMatchObject({ phase: 'active', setNumber: 2, setStartedAt: 6 })
  })

  it('goes to the next set directly with a 0 s rest or "next now"', () => {
    const summary = apply(initialSession(4), { type: 'ready', now: 0 }, { type: 'tick', now: 0 })
    const s1 = apply({ ...summary, phase: 'active' }, { type: 'finish', stats }, { type: 'rest', seconds: 0, now: 1 })
    expect(s1).toMatchObject({ phase: 'countdown', setNumber: 2 })
    const s2 = apply({ ...summary, phase: 'active' }, { type: 'finish', stats }, { type: 'nextNow', now: 1 })
    expect(s2).toMatchObject({ phase: 'countdown', setNumber: 2 })
  })

  it.each<[SessionState['phase'], SessionAction]>([
    ['setup', { type: 'tick', now: 0 }],
    ['setup', { type: 'pause', now: 0 }],
    ['setup', { type: 'resume', now: 0 }],
    ['setup', { type: 'finish', stats }],
    ['setup', { type: 'rest', seconds: 5, now: 0 }],
    ['setup', { type: 'nextNow', now: 0 }],
    ['setup', { type: 'skipRest', now: 0 }],
    ['setup', { type: 'cancel' }],
    ['active', { type: 'ready', now: 0 }],
    ['active', { type: 'resume', now: 0 }],
    ['active', { type: 'tick', now: 0 }],
    ['summary', { type: 'pause', now: 0 }],
    ['summary', { type: 'finish', stats }],
  ])('ignores invalid transitions (%s + %o)', (phase, action) => {
    const state: SessionState = { ...initialSession(3), phase }
    expect(sessionReducer(state, action)).toBe(state)
  })

  it('ignores resume without a recorded pause time', () => {
    const state: SessionState = { ...initialSession(3), phase: 'paused', pausedAt: null }
    expect(sessionReducer(state, { type: 'resume', now: 5 })).toBe(state)
  })
})
