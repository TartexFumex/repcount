/**
 * Library of exercises available in custom workouts.
 *
 * Much larger than the list of activities the camera understands: every
 * activity is in the library, the other exercises are done without the
 * camera. The animations are in lib/moves, the names in the i18n catalogues.
 */
import { isActivityId, isHold, type ActivityId } from './activities'

export const PARTS = ['upper', 'legs', 'core', 'cardio', 'skills', 'stretch'] as const
export type Part = (typeof PARTS)[number]
export type Unit = 'reps' | 'seconds'
export type Gear = 'bench' | 'bar' | 'lowBar' | 'bars' | 'parallettes' | 'pole'

export interface LibraryEntry {
  part: Part
  /** Unit and amount suggested when the exercise is added to a workout. */
  unit: Unit
  amount: number
  /** Equipment needed, none by default. */
  gear?: Gear
  /** The amount is to be done with each leg. */
  perLeg?: boolean
  /** Timed exercise done on one side, then on the other from half time. */
  switchSides?: boolean
  /** Speed of the animation (and of a rep, to estimate durations). */
  tempo?: 'fast' | 'slow'
}

const entries = {
  pushup: { part: 'upper', unit: 'reps', amount: 12 },
  kneepushup: { part: 'upper', unit: 'reps', amount: 10 },
  inclinepushup: { part: 'upper', unit: 'reps', amount: 12, gear: 'bench' },
  declinepushup: { part: 'upper', unit: 'reps', amount: 10, gear: 'bench' },
  pikepushup: { part: 'upper', unit: 'reps', amount: 8 },
  shouldertap: { part: 'upper', unit: 'reps', amount: 16 },
  benchdip: { part: 'upper', unit: 'reps', amount: 10, gear: 'bench' },
  dip: { part: 'upper', unit: 'reps', amount: 8, gear: 'bars' },
  pullup: { part: 'upper', unit: 'reps', amount: 6, gear: 'bar' },
  negpullup: { part: 'upper', unit: 'reps', amount: 5, gear: 'bar', tempo: 'slow' },
  row: { part: 'upper', unit: 'reps', amount: 10, gear: 'lowBar' },
  superman: { part: 'upper', unit: 'reps', amount: 12 },
  hang: { part: 'upper', unit: 'seconds', amount: 30, gear: 'bar' },
  squat: { part: 'legs', unit: 'reps', amount: 15 },
  jumpsquat: { part: 'legs', unit: 'reps', amount: 10 },
  wallsit: { part: 'legs', unit: 'seconds', amount: 40 },
  reverselunge: { part: 'legs', unit: 'reps', amount: 10, perLeg: true },
  jumplunge: { part: 'legs', unit: 'reps', amount: 16 },
  splitsquat: { part: 'legs', unit: 'reps', amount: 8, gear: 'bench', perLeg: true },
  stepup: { part: 'legs', unit: 'reps', amount: 10, gear: 'bench', perLeg: true },
  calfraise: { part: 'legs', unit: 'reps', amount: 20 },
  bridge: { part: 'legs', unit: 'reps', amount: 15 },
  legbridge: { part: 'legs', unit: 'reps', amount: 10, perLeg: true },
  donkeykick: { part: 'legs', unit: 'reps', amount: 12, perLeg: true },
  deadlift1: { part: 'legs', unit: 'reps', amount: 8, perLeg: true },
  situp: { part: 'core', unit: 'reps', amount: 15 },
  crunch: { part: 'core', unit: 'reps', amount: 20 },
  legraise: { part: 'core', unit: 'reps', amount: 12 },
  bicycle: { part: 'core', unit: 'reps', amount: 20 },
  hollow: { part: 'core', unit: 'seconds', amount: 25 },
  plank: { part: 'core', unit: 'seconds', amount: 40 },
  sideplank: { part: 'core', unit: 'seconds', amount: 40, switchSides: true },
  deadbug: { part: 'core', unit: 'reps', amount: 12 },
  birddog: { part: 'core', unit: 'reps', amount: 12 },
  kneeraise: { part: 'core', unit: 'reps', amount: 10, gear: 'bar' },
  jumpingjack: { part: 'cardio', unit: 'reps', amount: 30, tempo: 'fast' },
  burpee: { part: 'cardio', unit: 'reps', amount: 10 },
  highknees: { part: 'cardio', unit: 'seconds', amount: 30, tempo: 'fast' },
  buttkicks: { part: 'cardio', unit: 'seconds', amount: 30, tempo: 'fast' },
  climber: { part: 'cardio', unit: 'seconds', amount: 30, tempo: 'fast' },
  lsit: { part: 'skills', unit: 'seconds', amount: 15, gear: 'parallettes' },
  handstand: { part: 'skills', unit: 'seconds', amount: 20 },
  tuckplanche: { part: 'skills', unit: 'seconds', amount: 10 },
  advtuckplanche: { part: 'skills', unit: 'seconds', amount: 8 },
  planche: { part: 'skills', unit: 'seconds', amount: 5 },
  frontlever: { part: 'skills', unit: 'seconds', amount: 8, gear: 'bar' },
  humanflag: { part: 'skills', unit: 'seconds', amount: 5, gear: 'pole' },
  cobra: { part: 'stretch', unit: 'seconds', amount: 30 },
  childpose: { part: 'stretch', unit: 'seconds', amount: 40 },
  downdog: { part: 'stretch', unit: 'seconds', amount: 40 },
  forwardfold: { part: 'stretch', unit: 'seconds', amount: 40 },
  hipflexor: { part: 'stretch', unit: 'seconds', amount: 60, switchSides: true },
  quadstretch: { part: 'stretch', unit: 'seconds', amount: 60, switchSides: true },
  seatedfold: { part: 'stretch', unit: 'seconds', amount: 40 },
} satisfies Record<string, LibraryEntry>

export type LibraryId = keyof typeof entries

export const LIBRARY: Record<LibraryId, LibraryEntry> = entries
export const LIBRARY_IDS = Object.keys(entries) as LibraryId[]

export function isLibraryId(value: unknown): value is LibraryId {
  return typeof value === 'string' && Object.hasOwn(entries, value)
}

/**
 * The activity the camera can follow for this exercise and unit, or null: it
 * counts the reps of exercises and times holds, never the other way round.
 */
export function cameraActivity(id: LibraryId, unit: Unit): ActivityId | null {
  if (!isActivityId(id)) return null
  return isHold(id) === (unit === 'seconds') ? id : null
}
