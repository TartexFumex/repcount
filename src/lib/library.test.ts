import { describe, expect, it } from 'vitest'
import { createTranslator, type MessageKey } from '../i18n'
import { ACTIVITY_IDS, isHold } from './activities'
import { cameraActivity, isLibraryId, LIBRARY, LIBRARY_IDS, PARTS } from './library'
import { WORKOUT_LIMITS } from './workouts'

describe('exercise library', () => {
  it('contains every activity the camera understands, in its natural unit', () => {
    for (const id of ACTIVITY_IDS) {
      expect(LIBRARY[id].unit).toBe(isHold(id) ? 'seconds' : 'reps')
      expect(cameraActivity(id, LIBRARY[id].unit)).toBe(id)
    }
  })

  it('offers several exercises for every part of the body', () => {
    for (const part of PARTS) expect(LIBRARY_IDS.filter((id) => LIBRARY[id].part === part).length).toBeGreaterThanOrEqual(5)
  })

  it.each(LIBRARY_IDS)('%s has a valid default amount', (id) => {
    const { unit, amount } = LIBRARY[id]
    expect(amount).toBeGreaterThanOrEqual(WORKOUT_LIMITS[unit].min)
    expect(amount).toBeLessThanOrEqual(WORKOUT_LIMITS[unit].max)
  })

  it.each(['fr', 'en'] as const)('gives a different name to each exercise (%s)', (lang) => {
    const { t } = createTranslator(lang)
    const names = LIBRARY_IDS.map((id) => t(`exercise.${id}` as MessageKey))
    expect(new Set(names).size).toBe(names.length)
  })

  it('does not use the camera for other exercises, nor for the wrong unit', () => {
    expect(cameraActivity('squat', 'reps')).toBeNull()
    expect(cameraActivity('pushup', 'seconds')).toBeNull()
    expect(cameraActivity('lsit', 'reps')).toBeNull()
  })

  it('recognises its ids', () => {
    expect(isLibraryId('squat')).toBe(true)
    expect(isLibraryId('toString')).toBe(false)
    expect(isLibraryId(3)).toBe(false)
  })
})
