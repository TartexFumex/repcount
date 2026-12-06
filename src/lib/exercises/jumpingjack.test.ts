import { describe, expect, it } from 'vitest'
import { jumpingJackPose } from '../../test/poses'
import { LM } from '../landmarks'
import { displayAngle, EXERCISES } from './index'
import { feetSpread, JACK_ARMS_UP, JACK_FEET_APART } from './jumpingjack'

const jack = EXERCISES.jumpingjack
const ASPECT = 9 / 16 // phone held upright

describe('jumping jack', () => {
  it('is filmed from the front and labelled by the shoulder angle', () => {
    expect(jack.view).toBe('front')
    expect(jack.signalLabel).toBe('shoulder')
  })

  it.each([15, 45, 90, 125, 160])('measures an arm elevation of %i°', (deg) => {
    const m = jack.measure(jumpingJackPose(deg, 2), ASPECT, 'normal')
    expect(m?.value).toBeCloseTo(180 - deg, 0)
    expect(displayAngle('jumpingjack', m!.value)).toBeCloseTo(deg, 0)
  })

  it.each([1, 9 / 16, 16 / 9])('does not depend on the frame aspect ratio (%f)', (aspect) => {
    const m = jack.measure(jumpingJackPose(130, 2, { aspect }), aspect, 'normal')
    expect(m?.value).toBeCloseTo(50, 0)
  })

  it('measures the feet spread in hip widths', () => {
    expect(feetSpread(jumpingJackPose(20, 1), ASPECT)).toBeCloseTo(1)
    expect(feetSpread(jumpingJackPose(20, 2.5), ASPECT)).toBeCloseTo(2.5)
    expect(feetSpread(jumpingJackPose(20, 2, { hide: [LM.leftAnkle] }), ASPECT)).toBeNull()
  })

  it('requires the feet apart at the top, more in strict mode', () => {
    expect(jack.measure(jumpingJackPose(150, 1), ASPECT, 'easy')?.peakOk).toBe(false)
    expect(jack.measure(jumpingJackPose(150, 1.5), ASPECT, 'easy')?.peakOk).toBe(true)
    expect(jack.measure(jumpingJackPose(150, 1.5), ASPECT, 'strict')?.peakOk).toBe(false)
    expect(jack.measure(jumpingJackPose(150, 2), ASPECT, 'strict')?.peakOk).toBe(true)
  })

  it('does not block counting when the feet are out of the frame', () => {
    const m = jack.measure(jumpingJackPose(150, 1, { hide: [LM.leftAnkle, LM.rightAnkle] }), ASPECT, 'normal')
    expect(m?.peakOk).toBe(true)
    expect(m?.formValue).toBeUndefined()
  })

  it('uses one arm when the other is hidden, and needs at least one', () => {
    expect(jack.measure(jumpingJackPose(140, 2, { hide: [LM.rightWrist] }), ASPECT, 'normal')?.value).toBeCloseTo(40, 0)
    expect(jack.measure(jumpingJackPose(140, 2, { hide: [LM.leftWrist, LM.rightWrist] }), ASPECT, 'normal')).toBeNull()
  })

  it('checks that the whole body is framed', () => {
    expect(jack.checkFraming(jumpingJackPose(20))).toEqual({ ok: true, missing: [] })
    expect(jack.checkFraming(jumpingJackPose(20, 1, { hide: [LM.leftAnkle, LM.rightWrist] })).missing).toEqual([
      'wrist',
      'ankle',
    ])
  })

  it('derives the counter thresholds from the arm elevation', () => {
    for (const level of ['easy', 'normal', 'strict'] as const) {
      expect(jack.thresholds(level).peakBelow).toBe(180 - JACK_ARMS_UP[level])
      expect(jack.thresholds(level).restAbove).toBe(140)
    }
    expect(JACK_ARMS_UP.easy).toBeLessThan(JACK_ARMS_UP.strict)
    expect(JACK_FEET_APART.easy).toBeLessThan(JACK_FEET_APART.strict)
  })
})
