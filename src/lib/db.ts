/**
 * Local workout history stored in IndexedDB through Dexie.
 *
 * One row = one finished set. Sets of the same workout share a `sessionId`.
 * For a timed hold, `reps` is the number of holds and `holdMs` the best one.
 * Custom workouts are stored next to it, with a log of the ones done.
 * Nothing ever leaves the device; export/import uses plain JSON files.
 */
import Dexie, { type EntityTable } from 'dexie'
import { isActivityId, type ActivityId } from './activities'
import { parseWorkout, type Workout, type WorkoutStep } from './workouts'

export interface SetRecord {
  /** Auto-incremented primary key. */
  id?: number
  /** Groups the sets done in one workout. */
  sessionId: string
  exercise: ActivityId
  /** End of the set, epoch milliseconds. */
  date: number
  reps: number
  rejected: number
  durationMs: number
  /** Average lowest angle of valid reps (degrees), null if no valid rep. */
  avgDepth: number | null
  /** Street workout holds only: longest hold of the set, in milliseconds. */
  holdMs?: number
}

/**
 * A custom workout that was played. Kept apart from the sets: what is done
 * without the camera is only declared, so it must not count as a record.
 */
export interface WorkoutLog {
  id?: number
  name: string
  /** End of the workout, epoch milliseconds. */
  date: number
  durationMs: number
  /** Number of steps planned, all rounds included. */
  planned: number
  /** Steps done, in order. */
  done: WorkoutStep[]
}

export class RepCountDB extends Dexie {
  sets!: EntityTable<SetRecord, 'id'>
  workouts!: EntityTable<Workout, 'id'>
  logs!: EntityTable<WorkoutLog, 'id'>

  constructor(name = 'repcount') {
    super(name)
    // Indexes: primary key, then the fields used in queries.
    this.version(1).stores({ sets: '++id, date, exercise, sessionId' })
    // Version 2 only adds tables: the existing history is kept as it is.
    this.version(2).stores({ workouts: 'id, createdAt', logs: '++id, date' })
  }
}

export const db = new RepCountDB()

/** Saves a finished set and returns its id. */
export async function addSet(record: Omit<SetRecord, 'id'>, database: RepCountDB = db): Promise<number> {
  return (await database.sets.add(record)) as number
}

/** All sets, most recent first. */
export async function listSets(database: RepCountDB = db): Promise<SetRecord[]> {
  return database.sets.orderBy('date').reverse().toArray()
}

export async function deleteSet(id: number, database: RepCountDB = db): Promise<void> {
  await database.sets.delete(id)
}

/** Format of an exported history file. */
export interface ExportFile {
  app: 'repcount'
  version: 1
  exportedAt: string
  sets: Omit<SetRecord, 'id'>[]
  /** Absent from the files exported before custom workouts existed. */
  workouts?: Workout[]
  logs?: Omit<WorkoutLog, 'id'>[]
}

/** Custom workouts and their log, exported together with the sets. */
export interface WorkoutData {
  workouts: readonly Workout[]
  logs: readonly WorkoutLog[]
}

export function buildExport(
  sets: readonly SetRecord[],
  now = new Date(),
  { workouts, logs }: WorkoutData = { workouts: [], logs: [] },
): ExportFile {
  return {
    app: 'repcount',
    version: 1,
    exportedAt: now.toISOString(),
    sets: sets.map(({ id: _id, ...rest }) => rest),
    workouts: [...workouts],
    logs: logs.map(({ id: _id, ...rest }) => rest),
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Validates one imported set; returns null when it is malformed. */
export function parseSetRecord(raw: unknown): Omit<SetRecord, 'id'> | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.sessionId !== 'string' || !isActivityId(r.exercise)) return null
  if (!isNum(r.date) || !isNum(r.reps) || !isNum(r.rejected) || !isNum(r.durationMs)) return null
  if (r.reps < 0 || r.rejected < 0 || r.durationMs < 0) return null
  return {
    sessionId: r.sessionId,
    exercise: r.exercise,
    date: r.date,
    reps: Math.round(r.reps),
    rejected: Math.round(r.rejected),
    durationMs: r.durationMs,
    avgDepth: isNum(r.avgDepth) ? r.avgDepth : null,
    ...(isNum(r.holdMs) && r.holdMs >= 0 ? { holdMs: r.holdMs } : {}),
  }
}

function readExport(text: string): Partial<ExportFile> & Pick<ExportFile, 'sets'> {
  const data = JSON.parse(text) as Partial<ExportFile>
  if (!data || data.app !== 'repcount' || !Array.isArray(data.sets)) {
    throw new Error('Not a RepCount export')
  }
  return { ...data, sets: data.sets }
}

/** Validates one imported log; the steps go through the same checks as those of a workout. */
function parseLog(raw: unknown): Omit<WorkoutLog, 'id'> | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.name !== 'string' || !isNum(r.date) || !isNum(r.durationMs) || !isNum(r.planned)) return null
  const steps = parseWorkout({ id: 'log', name: r.name, steps: r.done })?.steps
  if (!steps || r.durationMs < 0) return null
  return { name: r.name, date: r.date, durationMs: r.durationMs, planned: Math.max(steps.length, Math.round(r.planned)), done: steps }
}

/** Custom workouts and logs of an export file; malformed ones are skipped. */
export function parseWorkoutData(text: string): { workouts: Workout[]; logs: Omit<WorkoutLog, 'id'>[] } {
  const { workouts, logs } = readExport(text)
  return {
    workouts: (Array.isArray(workouts) ? workouts : []).map(parseWorkout).filter((w): w is Workout => w !== null),
    logs: (Array.isArray(logs) ? logs : []).map(parseLog).filter((l): l is Omit<WorkoutLog, 'id'> => l !== null),
  }
}

/**
 * Parses the sets of an export file. Throws if the file is not a RepCount export;
 * individual malformed sets are skipped.
 */
export function parseExport(text: string): Omit<SetRecord, 'id'>[] {
  return readExport(text).sets.map(parseSetRecord).filter((s): s is Omit<SetRecord, 'id'> => s !== null)
}

/**
 * Imports sets, skipping the ones already present (same session, exercise
 * and date), so importing the same file twice does not duplicate anything.
 * Returns the number of sets actually added.
 */
export async function importSets(sets: readonly Omit<SetRecord, 'id'>[], database: RepCountDB = db): Promise<number> {
  const existing = await database.sets.toArray()
  const keys = new Set(existing.map((s) => `${s.sessionId}|${s.exercise}|${s.date}`))
  const fresh = sets.filter((s) => !keys.has(`${s.sessionId}|${s.exercise}|${s.date}`))
  if (fresh.length) await database.sets.bulkAdd(fresh)
  return fresh.length
}

/** Imports workouts and logs. The ones already on the phone are left untouched. Returns the number of workouts added. */
export async function importWorkoutData(
  { workouts, logs }: ReturnType<typeof parseWorkoutData>,
  database: RepCountDB = db,
): Promise<number> {
  const ids = new Set(await database.workouts.toCollection().primaryKeys())
  const fresh = workouts.filter((w) => !ids.has(w.id))
  await database.workouts.bulkPut(fresh)
  const known = new Set((await database.logs.toArray()).map((l) => `${l.name}|${l.date}`))
  await database.logs.bulkAdd(logs.filter((l) => !known.has(`${l.name}|${l.date}`)))
  return fresh.length
}

/** Custom workouts, most recent first. */
export async function listWorkouts(database: RepCountDB = db): Promise<Workout[]> {
  return database.workouts.orderBy('createdAt').reverse().toArray()
}

/** Creates or replaces a custom workout. */
export async function saveWorkout(workout: Workout, database: RepCountDB = db): Promise<void> {
  await database.workouts.put(workout)
}

/** Workouts done, most recent first. */
export async function listLogs(database: RepCountDB = db): Promise<WorkoutLog[]> {
  return database.logs.orderBy('date').reverse().toArray()
}
