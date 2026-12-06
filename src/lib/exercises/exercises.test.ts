import { describe, expect, it } from 'vitest'
import { pullupPose, pushupPose, situpPose } from '../../test/poses'
import { LM } from '../landmarks'
import { EXERCISE_IDS, EXERCISES, isExerciseId, type Strictness } from './index'
import { PULLUP_NOSE_TOLERANCE } from './pullup'
import { PUSHUP_BODY_LINE, PUSHUP_PEAK } from './pushup'
import { SITUP_PEAK } from './situp'

const LEVELS: Strictness[] = ['easy', 'normal', 'strict']
const ASPECT = 16 / 9

describe('exercise registry', () => {
  it('registers the four exercises in display order', () => {
    expect(EXERCISE_IDS).toEqual(['pushup', 'situp', 'pullup', 'jumpingjack'])
    for (const id of EXERCISE_IDS) expect(EXERCISES[id].id).toBe(id)
  })

  it('validates ids coming from outside', () => {
    expect(isExerciseId('pushup')).toBe(true)
    expect(isExerciseId('squat')).toBe(false)
    expect(isExerciseId(undefined)).toBe(false)
    expect(isExerciseId('toString')).toBe(false)
    expect(isExerciseId('__proto__')).toBe(false)
    expect(isExerciseId(42)).toBe(false)
  })

  it.each(EXERCISE_IDS)('%s has consistent thresholds at every level', (id) => {
    for (const level of LEVELS) {
      const th = EXERCISES[id].thresholds(level)
      expect(th.peakBelow).toBeLessThan(th.restAbove)
      expect(th.restAbove - th.attemptMargin).toBeGreaterThan(th.peakBelow)
      expect(th.minRepMs).toBeGreaterThan(0)
    }
  })

  it('makes stricter levels demand more range of motion', () => {
    expect(PUSHUP_PEAK.easy).toBeGreaterThan(PUSHUP_PEAK.normal)
    expect(PUSHUP_PEAK.normal).toBeGreaterThan(PUSHUP_PEAK.strict)
    expect(SITUP_PEAK.easy).toBeGreaterThan(SITUP_PEAK.strict)
    expect(PUSHUP_BODY_LINE.easy).toBeLessThan(PUSHUP_BODY_LINE.strict)
    expect(PULLUP_NOSE_TOLERANCE.easy).toBeGreaterThan(PULLUP_NOSE_TOLERANCE.strict)
  })
})

describe('push-up', () => {
  const ex = EXERCISES.pushup

  it.each([175, 150, 120, 100, 90, 75])('measures an elbow angle of %i°', (deg) => {
    const m = ex.measure(pushupPose(deg), ASPECT, 'normal')
    expect(m?.value).toBeCloseTo(deg, 0)
  })

  it.each(['left', 'right'] as const)('works whichever side (%s) faces the camera', (side) => {
    const m = ex.measure(pushupPose(95, 175, { side }), ASPECT, 'normal')
    expect(m?.value).toBeCloseTo(95, 0)
  })

  it.each([1, 4 / 3, 16 / 9, 9 / 16])('is independent of the frame aspect ratio (%f)', (aspect) => {
    const m = ex.measure(pushupPose(110, 175, { aspect }), aspect, 'normal')
    expect(m?.value).toBeCloseTo(110, 0)
  })

  it('accepts a straight body and rejects sagging hips', () => {
    expect(ex.measure(pushupPose(90, 172), ASPECT, 'normal')?.formOk).toBe(true)
    const sagging = ex.measure(pushupPose(90, 130), ASPECT, 'normal')
    expect(sagging?.formOk).toBe(false)
    expect(sagging?.formValue).toBeCloseTo(130, 0)
  })

  it('tolerates a less straight body in easy mode', () => {
    expect(ex.measure(pushupPose(90, 140), ASPECT, 'easy')?.formOk).toBe(true)
    expect(ex.measure(pushupPose(90, 140), ASPECT, 'strict')?.formOk).toBe(false)
  })

  it('skips the posture check when the legs are not visible', () => {
    const m = ex.measure(pushupPose(90, 120, { hide: [LM.leftAnkle] }), ASPECT, 'normal')
    expect(m).toMatchObject({ formOk: true })
  })

  it('returns null when the arm is not visible', () => {
    expect(ex.measure(pushupPose(90, 175, { hide: [LM.leftWrist, LM.rightWrist] }), ASPECT, 'normal')).toBeNull()
  })

  it('checks the framing', () => {
    expect(ex.checkFraming(pushupPose(170))).toEqual({ ok: true, missing: [] })
    const framing = ex.checkFraming(pushupPose(170, 175, { hide: [LM.leftAnkle, LM.rightAnkle] }))
    expect(framing.ok).toBe(false)
    expect(framing.missing).toEqual(['ankle'])
  })
})

describe('sit-up', () => {
  const ex = EXERCISES.situp

  it.each([140, 115, 90, 70, 55])('measures a hip angle of %i°', (deg) => {
    expect(ex.measure(situpPose(deg), ASPECT, 'normal')?.value).toBeCloseTo(deg, 0)
  })

  it('never rejects for posture', () => {
    expect(ex.measure(situpPose(60), ASPECT, 'strict')).toMatchObject({ formOk: true, peakOk: true })
  })

  it('needs the shoulder, hip and knee', () => {
    expect(ex.measure(situpPose(60, { hide: [LM.leftKnee, LM.rightKnee] }), ASPECT, 'normal')).toBeNull()
    expect(ex.checkFraming(situpPose(60, { hide: [LM.leftKnee, LM.rightKnee] })).missing).toEqual(['knee'])
    expect(ex.checkFraming(situpPose(60)).ok).toBe(true)
  })
})

describe('pull-up', () => {
  const ex = EXERCISES.pullup

  it.each([175, 150, 110, 70])('measures an elbow angle of %i° on both arms', (deg) => {
    expect(ex.measure(pullupPose(deg), ASPECT, 'normal')?.value).toBeCloseTo(deg, 0)
  })

  it('uses a single arm when the other is hidden', () => {
    const m = ex.measure(pullupPose(100, { hide: [LM.rightWrist] }), ASPECT, 'normal')
    expect(m?.value).toBeCloseTo(100, 0)
  })

  it('requires the nose to reach the hands at the top', () => {
    expect(ex.measure(pullupPose(175), ASPECT, 'normal')?.peakOk).toBe(false)
    expect(ex.measure(pullupPose(50), ASPECT, 'normal')?.peakOk).toBe(true)
  })

  it('is more tolerant in easy mode than in strict mode', () => {
    // A pose where the nose is slightly below the hands.
    const pose = pullupPose(85)
    const results = LEVELS.map((level) => ex.measure(pose, ASPECT, level)?.peakOk)
    expect(results[0]).toBe(true)
    expect(results[2]).toBe(false)
  })

  it('cannot judge the peak without the hands', () => {
    const m = ex.measure(pullupPose(60, { hide: [LM.leftWrist, LM.rightWrist] }), ASPECT, 'normal')
    expect(m).toBeNull()
  })

  it('reports missing head and arms in the framing check', () => {
    expect(ex.checkFraming(pullupPose(170)).ok).toBe(true)
    const framing = ex.checkFraming(pullupPose(170, { hide: [LM.nose, LM.leftElbow] }))
    expect(framing.missing).toEqual(['nose', 'elbow'])
  })
})
