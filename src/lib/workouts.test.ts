import { describe, expect, it } from 'vitest'
import { createTranslator } from '../i18n'
import { presetName } from '../hooks/useWorkout'
import { LIBRARY } from './library'
import {
  cameraFor,
  defaultStep,
  estimateMinutes,
  findPresets,
  FOCUSES,
  isPresetId,
  LEVELS,
  newId,
  parseWorkout,
  PRESETS,
  presetToWorkout,
  WORKOUT_LIMITS,
  type WorkoutStep,
} from './workouts'

const step = (patch: Partial<WorkoutStep> = {}): WorkoutStep => ({ exercise: 'plank', unit: 'seconds', amount: 60, rest: 30, ...patch })

describe('estimateMinutes', () => {
  it('adds the steps, the rests between them and the rests between rounds', () => {
    // Round: 60 + 30 + 60 = 150 s; three rounds and two rests of 75 s = 600 s.
    expect(estimateMinutes({ steps: [step(), step()], rounds: 3, roundRest: 75 })).toBe(10)
  })

  it('ignores the rest after the last step', () => {
    expect(estimateMinutes({ steps: [step({ rest: 600 })], rounds: 1, roundRest: 600 })).toBe(1)
  })

  it('counts both legs, and is never zero', () => {
    const lunges = (exercise: WorkoutStep['exercise']) => estimateMinutes({ steps: [step({ exercise, unit: 'reps', amount: 40 })], rounds: 1, roundRest: 0 })
    expect(lunges('squat')).toBe(2)
    expect(lunges('reverselunge')).toBe(4)
    expect(estimateMinutes({ steps: [step({ amount: 5 })], rounds: 1, roundRest: 0 })).toBe(1)
  })
})

describe('cameraFor', () => {
  it('needs the camera to be on and an exercise it understands', () => {
    const pushups = { exercise: 'pushup', unit: 'reps' } as const
    expect(cameraFor(pushups, true)).toBe('pushup')
    expect(cameraFor(pushups, false)).toBeNull()
    expect(cameraFor({ exercise: 'squat', unit: 'reps' }, true)).toBeNull()
  })
})

describe('parseWorkout', () => {
  const valid = { id: 'a', name: ' Mine ', rounds: 2, roundRest: 45, camera: true, steps: [step()], createdAt: 7 }

  it('accepts a valid workout and trims its name', () => {
    expect(parseWorkout(valid)).toEqual({ ...valid, name: 'Mine' })
  })

  it.each([
    ['nothing', null],
    ['no id', { ...valid, id: undefined }],
    ['an empty id', { ...valid, id: '' }],
    ['the id of a preset', { ...valid, id: 'preset-legs-beginner' }],
    ['no name', { ...valid, name: 3 }],
    ['no steps', { ...valid, steps: [] }],
    ['only unknown exercises', { ...valid, steps: [step({ exercise: 'curling' as never })] }],
    ['only unknown units', { ...valid, steps: [step({ unit: 'km' as never })] }],
  ])('refuses a workout with %s', (_name, raw) => {
    expect(parseWorkout(raw)).toBeNull()
  })

  it('brings numbers back within the limits and fills the missing ones', () => {
    const parsed = parseWorkout({ ...valid, rounds: 999, roundRest: 'x', createdAt: null, steps: [step({ amount: 1, rest: -5 }), { ...step(), rest: undefined }] })
    expect(parsed).toMatchObject({ rounds: WORKOUT_LIMITS.rounds.max, roundRest: 0, createdAt: 0 })
    expect(parsed?.steps.map((s) => [s.amount, s.rest])).toEqual([[WORKOUT_LIMITS.seconds.min, 0], [60, 0]])
  })
})

describe('presets', () => {
  it('has unique ids, reserved to presets', () => {
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length)
    expect(PRESETS.every((p) => isPresetId(p.id))).toBe(true)
    expect(isPresetId(newId())).toBe(false)
  })

  it.each(FOCUSES.flatMap((focus) => LEVELS.map((level) => [focus, level] as const)))('offers a workout for %s, %s', (focus, level) => {
    expect(findPresets(focus, level).length).toBeGreaterThan(0)
  })

  it.each(PRESETS)('$id is valid, named in both languages and of a reasonable length', (p) => {
    const workout = presetToWorkout(p, 'x')
    expect(parseWorkout({ ...workout, id: 'copy' })).toEqual({ ...workout, id: 'copy' })
    for (const lang of ['fr', 'en'] as const) expect(createTranslator(lang).t(presetName(p))).not.toMatch(/^preset\./)
    expect(estimateMinutes(workout)).toBeGreaterThanOrEqual(3)
    expect(estimateMinutes(workout)).toBeLessThanOrEqual(45)
  })

  it('gives copies: editing one does not change the preset', () => {
    const workout = presetToWorkout(PRESETS[0], 'x')
    workout.steps[0].amount = 99
    expect(PRESETS[0].steps[0].amount).not.toBe(99)
  })
})

describe('defaultStep', () => {
  it('uses the usual amount of the exercise', () => {
    expect(defaultStep('wallsit')).toEqual({ exercise: 'wallsit', unit: 'seconds', amount: LIBRARY.wallsit.amount, rest: 30 })
  })
})
