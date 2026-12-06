/** Statistics computed at the end of a set, shown on the summary screen. */
import { mean } from './geometry'
import type { RejectReason, RepEvent } from './repCounter'

export interface SetStats {
  /** Valid repetitions. */
  reps: number
  /** Attempts that were not counted. */
  rejected: number
  /** Number of rejected attempts per reason. */
  rejectedByReason: Record<RejectReason, number>
  /** Lowest value reached by each attempt rejected for depth (e.g. 118° for a shallow push-up). */
  rejectedDepths: number[]
  /** Total duration of the set in milliseconds. */
  durationMs: number
  /** Average duration of a valid repetition in milliseconds (NaN if none). */
  avgRepMs: number
  /** Average depth of valid repetitions (lowest angle), NaN if none. */
  avgDepth: number
  /** Best (lowest) depth of valid repetitions, NaN if none. */
  bestDepth: number
}

/**
 * Summarises the events of a set.
 * @param events every finished attempt of the set
 * @param durationMs time between the start and the end of the set
 */
export function computeSetStats(events: readonly RepEvent[], durationMs: number): SetStats {
  const valid = events.filter((e) => e.counted)
  const rejected = events.filter((e) => !e.counted)
  const rejectedByReason: Record<RejectReason, number> = { depth: 0, form: 0, tooFast: 0 }
  for (const e of rejected) if (e.reason) rejectedByReason[e.reason] += 1
  return {
    reps: valid.length,
    rejected: rejected.length,
    rejectedByReason,
    rejectedDepths: rejected.filter((e) => e.reason === 'depth').map((e) => Math.round(e.minValue)),
    durationMs: Math.max(0, durationMs),
    avgRepMs: mean(valid.map((e) => e.durationMs)),
    avgDepth: mean(valid.map((e) => e.minValue)),
    bestDepth: valid.length ? Math.min(...valid.map((e) => e.minValue)) : Number.NaN,
  }
}

/** Formats milliseconds as m:ss (e.g. 46000 -> "0:46"). */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0:00'
  const total = Math.round(ms / 1000)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}
