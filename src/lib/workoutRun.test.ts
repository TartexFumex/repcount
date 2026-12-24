import { describe, expect, it } from 'vitest'
import { initialRun, READY_SECONDS, runReducer, unroll, type RunAction, type RunState } from './workoutRun'
import type { Workout } from './workouts'

const workout: Workout = {
  id: 'w',
  name: 'Test',
  rounds: 2,
  roundRest: 40,
  camera: false,
  createdAt: 0,
  steps: [
    { exercise: 'squat', unit: 'reps', amount: 10, rest: 20 },
    { exercise: 'plank', unit: 'seconds', amount: 5, rest: 99 },
  ],
}
const start = (patch: Partial<Workout> = {}, countdown = 0) => initialRun({ workout: { ...workout, ...patch }, countdown })
const play = (state: RunState, ...actions: RunAction[]) => actions.reduce(runReducer, state)
const ticks = (n: number): RunAction[] => Array.from({ length: n }, () => ({ type: 'tick' }))
const DONE: RunAction = { type: 'next', completed: true }
const SKIP: RunAction = { type: 'next' }

describe('unroll', () => {
  it('repeats the steps and rests between rounds after the last one', () => {
    expect(unroll(workout).map((s) => [s.exercise, s.round, s.rest])).toEqual([
      ['squat', 1, 20],
      ['plank', 1, 40],
      ['squat', 2, 20],
      ['plank', 2, 40],
    ])
  })
})

describe('runReducer', () => {
  it('starts with the countdown of the settings', () => {
    const state = start({}, 5)
    expect(state).toMatchObject({ phase: 'ready', remaining: 5, index: 0 })
    expect(play(state, ...ticks(4))).toMatchObject({ phase: 'ready', remaining: 1 })
    expect(play(state, ...ticks(5))).toMatchObject({ phase: 'work', index: 0 })
  })

  it('waits for the user during reps, however long they take', () => {
    expect(play(start(), ...ticks(300))).toMatchObject({ phase: 'work', index: 0, done: [] })
  })

  it('plays a whole workout, rests included, and records every step', () => {
    let state = play(start(), DONE)
    expect(state).toMatchObject({ phase: 'rest', remaining: 20, index: 0 })
    state = play(state, ...ticks(20))
    expect(state).toMatchObject({ phase: 'work', remaining: 5, index: 1 })
    state = play(state, ...ticks(5))
    expect(state).toMatchObject({ phase: 'rest', remaining: 40, index: 1 })
    state = play(state, SKIP, DONE, SKIP)
    expect(state).toMatchObject({ phase: 'work', index: 3 })
    // No rest once the last step is over.
    state = play(state, ...ticks(5))
    expect(state.phase).toBe('done')
    expect(state.done.map((s) => s.exercise)).toEqual(['squat', 'plank', 'squat', 'plank'])
    expect(play(state, ...ticks(3), DONE, { type: 'pause' })).toEqual(state)
  })

  it('does not record a skipped step', () => {
    expect(play(start(), SKIP).done).toEqual([])
  })

  it('gives a short countdown when there is no rest between two steps', () => {
    const steps = workout.steps.map((s) => ({ ...s, rest: 0 }))
    expect(play(start({ steps }), DONE)).toMatchObject({ phase: 'ready', remaining: READY_SECONDS, index: 1 })
  })

  it('stops the clock during a pause, and leaving a phase ends the pause', () => {
    const paused = play(start(), DONE, ...ticks(3), { type: 'pause' }, ...ticks(10))
    expect(paused).toMatchObject({ phase: 'rest', remaining: 17, paused: true })
    expect(play(paused, { type: 'resume' }, ...ticks(1))).toMatchObject({ remaining: 16, paused: false })
    expect(play(paused, SKIP)).toMatchObject({ phase: 'work', paused: false })
  })

  it('extends a rest, and nothing else', () => {
    const resting = play(start(), DONE, { type: 'extend', seconds: 15 })
    expect(resting.remaining).toBe(35)
    const working = play(resting, SKIP)
    expect(play(working, { type: 'extend', seconds: 15 })).toEqual(working)
  })

  describe('with the camera', () => {
    const steps: Workout['steps'] = [
      { exercise: 'pushup', unit: 'reps', amount: 10, rest: 0 },
      { exercise: 'lsit', unit: 'seconds', amount: 10, rest: 0 },
      { exercise: 'squat', unit: 'reps', amount: 10, rest: 0 },
    ]

    it('leaves the countdown and the clock to the camera screens', () => {
      const state = start({ camera: true, steps }, 5)
      expect(state).toMatchObject({ phase: 'work', index: 0 })
      const hold = play(state, DONE)
      expect(hold).toMatchObject({ phase: 'work', index: 1 })
      expect(play(hold, ...ticks(30))).toEqual(hold)
      expect(play(hold, DONE)).toMatchObject({ phase: 'ready', index: 2 })
    })

    it('restarts the step without the camera, then with it again', () => {
      const off = play(start({ camera: true, steps }), { type: 'camera', on: false })
      expect(off).toMatchObject({ camera: false, phase: 'ready', remaining: READY_SECONDS, index: 0 })
      expect(play(off, { type: 'camera', on: true })).toMatchObject({ camera: true, phase: 'work', index: 0 })
    })

    it('does not disturb a step the camera does not follow, nor a rest', () => {
      const squats = play(start({ steps }), DONE, SKIP, SKIP, SKIP)
      expect(squats).toMatchObject({ index: 2, phase: 'work' })
      expect(play(squats, { type: 'camera', on: true })).toEqual({ ...squats, camera: true })
      const resting = play(start(), DONE)
      expect(play(resting, { type: 'camera', on: true })).toEqual({ ...resting, camera: true })
    })
  })
})
