import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  addSet,
  buildExport,
  deleteSet,
  importSets,
  importWorkoutData,
  listLogs,
  listSets,
  listWorkouts,
  parseExport,
  parseSetRecord,
  parseWorkoutData,
  RepCountDB,
  saveWorkout,
  type SetRecord,
  type WorkoutLog,
} from './db'
import type { Workout } from './workouts'

let database: RepCountDB
let counter = 0

const sample = (overrides: Partial<SetRecord> = {}): Omit<SetRecord, 'id'> => ({
  sessionId: 's1',
  exercise: 'pushup',
  date: 1_000,
  reps: 20,
  rejected: 1,
  durationMs: 46_000,
  avgDepth: 84,
  ...overrides,
})

beforeEach(() => {
  counter += 1
  database = new RepCountDB(`test-${counter}`)
})
afterEach(async () => {
  await database.delete()
})

describe('history database', () => {
  it('stores sets and lists them most recent first', async () => {
    await addSet(sample({ date: 1 }), database)
    await addSet(sample({ date: 3 }), database)
    await addSet(sample({ date: 2 }), database)
    const sets = await listSets(database)
    expect(sets.map((s) => s.date)).toEqual([3, 2, 1])
    expect(sets.every((s) => typeof s.id === 'number')).toBe(true)
  })

  it('deletes a set', async () => {
    const id = await addSet(sample(), database)
    await deleteSet(id, database)
    expect(await listSets(database)).toHaveLength(0)
  })

  it('exports and re-imports without duplicates', async () => {
    await addSet(sample({ date: 1 }), database)
    await addSet(sample({ date: 2, exercise: 'pullup', reps: 6 }), database)
    const file = JSON.stringify(buildExport(await listSets(database), new Date('2026-12-06T10:00:00Z')))

    const other = new RepCountDB(`test-import-${counter}`)
    expect(await importSets(parseExport(file), other)).toBe(2)
    expect(await importSets(parseExport(file), other)).toBe(0) // second import adds nothing
    expect((await listSets(other)).map((s) => s.reps)).toEqual([6, 20])
    await other.delete()
  })
})

describe('export format', () => {
  it('drops database ids and records metadata', () => {
    const file = buildExport([{ ...sample(), id: 7 }], new Date('2026-12-06T10:00:00Z'))
    expect(file).toMatchObject({ app: 'repcount', version: 1, exportedAt: '2026-12-06T10:00:00.000Z' })
    expect(file.sets[0]).not.toHaveProperty('id')
  })

  it('rejects files that are not RepCount exports', () => {
    expect(() => parseExport('{"app":"other","sets":[]}')).toThrow('Not a RepCount export')
    expect(() => parseExport('{"app":"repcount"}')).toThrow('Not a RepCount export')
    expect(() => parseExport('not json')).toThrow(SyntaxError)
    expect(() => parseExport('null')).toThrow('Not a RepCount export')
  })

  it('skips malformed sets but keeps valid ones', () => {
    const text = JSON.stringify({
      app: 'repcount',
      version: 1,
      sets: [sample(), { ...sample(), exercise: 'squat' }, { ...sample(), reps: -1 }, 'garbage', null],
    })
    expect(parseExport(text)).toHaveLength(1)
  })

  it('validates each field of an imported set', () => {
    expect(parseSetRecord(sample())).toEqual(sample())
    expect(parseSetRecord({ ...sample(), avgDepth: 'deep' })?.avgDepth).toBeNull()
    expect(parseSetRecord({ ...sample(), reps: 3.6 })?.reps).toBe(4)
    expect(parseSetRecord({ ...sample(), sessionId: 1 })).toBeNull()
    expect(parseSetRecord({ ...sample(), date: Number.NaN })).toBeNull()
    expect(parseSetRecord({ ...sample(), durationMs: -1 })).toBeNull()
  })

  it('accepts street workout holds with their best hold time', () => {
    const hold = { ...sample(), exercise: 'lsit', reps: 2, avgDepth: null, holdMs: 12_500 }
    expect(parseSetRecord(hold)).toEqual(hold)
    expect(parseSetRecord({ ...hold, exercise: 'flagpole' })).toBeNull()
  })

  it('drops an invalid hold time but keeps the set', () => {
    for (const holdMs of [-1, Number.NaN, 'long', Infinity]) {
      const parsed = parseSetRecord({ ...sample(), exercise: 'planche', holdMs })
      expect(parsed).not.toBeNull()
      expect(parsed).not.toHaveProperty('holdMs')
    }
  })

  it('stores and lists holds', async () => {
    await addSet(sample({ exercise: 'handstand', holdMs: 30_000 }), database)
    const [stored] = await listSets(database)
    expect(stored).toMatchObject({ exercise: 'handstand', holdMs: 30_000 })
  })
})

describe('custom workouts', () => {
  const workout: Workout = {
    id: 'w1',
    name: 'Legs',
    rounds: 3,
    roundRest: 60,
    camera: true,
    steps: [{ exercise: 'squat', unit: 'reps', amount: 15, rest: 30 }],
    createdAt: 5,
  }
  const log: Omit<WorkoutLog, 'id'> = { name: 'Legs', date: 9, durationMs: 60_000, planned: 3, done: workout.steps }

  it('keeps the history recorded by the previous version of the app', async () => {
    const name = `test-upgrade-${counter}`
    const old = new Dexie(name)
    old.version(1).stores({ sets: '++id, date, exercise, sessionId' })
    await old.table('sets').add(sample({ reps: 33 }))
    old.close()

    const upgraded = new RepCountDB(name)
    expect((await listSets(upgraded)).map((s) => s.reps)).toEqual([33])
    await saveWorkout(workout, upgraded)
    expect(await listWorkouts(upgraded)).toEqual([workout])
    await upgraded.delete()
  })

  it('lists the most recent workouts first and replaces an edited one', async () => {
    await saveWorkout(workout, database)
    await saveWorkout({ ...workout, id: 'w2', createdAt: 8 }, database)
    await saveWorkout({ ...workout, name: 'Strong legs' }, database)
    expect((await listWorkouts(database)).map((w) => `${w.id} ${w.name}`)).toEqual(['w2 Legs', 'w1 Strong legs'])
  })

  it('exports workouts and logs, and re-imports them without duplicates', async () => {
    const file = JSON.stringify(buildExport([], new Date(0), { workouts: [workout], logs: [{ ...log, id: 4 }] }))
    expect(await importWorkoutData(parseWorkoutData(file), database)).toBe(1)
    expect(await importWorkoutData(parseWorkoutData(file), database)).toBe(0)
    expect(await listWorkouts(database)).toEqual([workout])
    const logs = await listLogs(database)
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject(log)
  })

  it('does not overwrite a workout changed since the export', async () => {
    await saveWorkout({ ...workout, name: 'Changed' }, database)
    await importWorkoutData({ workouts: [workout], logs: [] }, database)
    expect((await listWorkouts(database))[0].name).toBe('Changed')
  })

  it('accepts files without workouts and skips malformed entries', () => {
    const base = { app: 'repcount', version: 1, sets: [] }
    expect(parseWorkoutData(JSON.stringify(base))).toEqual({ workouts: [], logs: [] })
    const bad = {
      ...base,
      workouts: [null, { id: 'x' }, workout],
      logs: [3, { name: 'x' }, { ...log, done: [] }, { ...log, durationMs: -1 }, log],
    }
    expect(parseWorkoutData(JSON.stringify(bad))).toEqual({ workouts: [workout], logs: [log] })
    expect(() => parseWorkoutData('{}')).toThrow('Not a RepCount export')
  })
})
