/**
 * Local workout history stored in IndexedDB through Dexie.
 *
 * One row = one finished set. Sets of the same workout share a `sessionId`.
 * Nothing ever leaves the device; export/import uses plain JSON files.
 */
import Dexie, { type EntityTable } from 'dexie'
import { isExerciseId, type ExerciseId } from './exercises'

export interface SetRecord {
  /** Auto-incremented primary key. */
  id?: number
  /** Groups the sets done in one workout. */
  sessionId: string
  exercise: ExerciseId
  /** End of the set, epoch milliseconds. */
  date: number
  reps: number
  rejected: number
  durationMs: number
  /** Average lowest angle of valid reps (degrees), null if no valid rep. */
  avgDepth: number | null
}

export class RepCountDB extends Dexie {
  sets!: EntityTable<SetRecord, 'id'>

  constructor(name = 'repcount') {
    super(name)
    // Indexes: primary key, then the fields used in queries.
    this.version(1).stores({ sets: '++id, date, exercise, sessionId' })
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
}

export function buildExport(sets: readonly SetRecord[], now = new Date()): ExportFile {
  return {
    app: 'repcount',
    version: 1,
    exportedAt: now.toISOString(),
    sets: sets.map(({ id: _id, ...rest }) => rest),
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Validates one imported set; returns null when it is malformed. */
export function parseSetRecord(raw: unknown): Omit<SetRecord, 'id'> | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.sessionId !== 'string' || !isExerciseId(r.exercise)) return null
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
  }
}

/**
 * Parses an export file. Throws if the file is not a RepCount export;
 * individual malformed sets are skipped.
 */
export function parseExport(text: string): Omit<SetRecord, 'id'>[] {
  const data = JSON.parse(text) as Partial<ExportFile>
  if (!data || data.app !== 'repcount' || !Array.isArray(data.sets)) {
    throw new Error('Not a RepCount export')
  }
  return data.sets.map(parseSetRecord).filter((s): s is Omit<SetRecord, 'id'> => s !== null)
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
