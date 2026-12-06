import { describe, expect, it } from 'vitest'
import { LM, SIDES } from '../landmarks'
import { handstandPose, humanFlagPose, jitter, leverPose, lsitPose, plancheStagePose, seededRandom } from '../../test/poses'
import { HOLD_IDS, HOLDS, isHoldId } from './definitions'
import type { HoldCheck } from './types'

/** Keys of the criteria that failed. */
const failed = (check: HoldCheck | null) => check?.criteria.filter((c) => !c.ok).map((c) => c.key)

const SIDE_ASPECT = 16 / 9

describe('registry', () => {
  it('has seven holds in display order, the planche stages together', () => {
    expect(HOLD_IDS).toEqual(['lsit', 'handstand', 'frontlever', 'humanflag', 'tuckplanche', 'advtuckplanche', 'planche'])
    expect(Object.keys(HOLDS).toSorted()).toEqual([...HOLD_IDS].toSorted())
    for (const id of HOLD_IDS) expect(HOLDS[id].id).toBe(id)
  })

  it.each([
    ['lsit', true],
    ['planche', true],
    ['pushup', false],
    ['', false],
    [42, false],
    [null, false],
    ['toString', false],
  ])('isHoldId(%o) = %s', (value, expected) => {
    expect(isHoldId(value)).toBe(expected)
  })

  it('humanflag is filmed from the front, the others from the side', () => {
    expect(HOLDS.humanflag.view).toBe('front')
    for (const id of HOLD_IDS.filter((h) => h !== 'humanflag')) expect(HOLDS[id].view).toBe('side')
  })
})

describe('L-sit', () => {
  const ev = (pose = lsitPose(), s: 'easy' | 'normal' | 'strict' = 'normal') => HOLDS.lsit.evaluate(pose, SIDE_ASPECT, s)

  it('accepts a clean L-sit', () => {
    expect(ev()?.inPosition).toBe(true)
    expect(ev()?.criteria.map((c) => c.key)).toEqual([
      'torsoUpright',
      'legsHorizontal',
      'legsStraight',
      'armsStraight',
      'handsBelow',
    ])
  })

  it('works on the right side and on a portrait frame', () => {
    expect(HOLDS.lsit.evaluate(lsitPose({ side: 'right' }), SIDE_ASPECT, 'normal')?.inPosition).toBe(true)
    expect(HOLDS.lsit.evaluate(lsitPose({ aspect: 4 / 3 }), 4 / 3, 'normal')?.inPosition).toBe(true)
  })

  it.each([
    [{ legDrop: 35 }, ['legsHorizontal']],
    [{ kneeBend: 60 }, ['legsHorizontal', 'legsStraight']],
    [{ elbowBend: 60 }, ['armsStraight']],
    [{ torsoTilt: 40 }, ['torsoUpright']],
  ])('rejects %o', (opts, keys) => {
    const check = ev(lsitPose(opts))
    expect(check?.inPosition).toBe(false)
    for (const key of keys) expect(failed(check)).toContain(key)
  })

  it('strictness changes the verdict for a borderline leg drop', () => {
    const pose = lsitPose({ legDrop: 24 })
    expect(ev(pose, 'easy')?.inPosition).toBe(true)
    expect(ev(pose, 'normal')?.inPosition).toBe(false)
  })

  it('returns null when a needed landmark is hidden, and framing names it', () => {
    const pose = lsitPose({ hide: [SIDES.left.ankle, SIDES.right.ankle] })
    expect(ev(pose)).toBeNull()
    expect(HOLDS.lsit.checkFraming(pose)).toEqual({ ok: false, missing: ['ankle'] })
    expect(HOLDS.lsit.checkFraming(lsitPose()).ok).toBe(true)
  })

  it('a standing person is not in an L-sit', () => {
    expect(ev(handstandPose({ upright: true }))?.inPosition).toBe(false)
  })
})

describe('front lever', () => {
  const ev = (pose = leverPose(), s: 'easy' | 'normal' | 'strict' = 'normal') =>
    HOLDS.frontlever.evaluate(pose, SIDE_ASPECT, s)

  it('accepts a clean front lever', () => {
    expect(ev()?.inPosition).toBe(true)
    expect(ev(leverPose({ side: 'right' }))?.inPosition).toBe(true)
  })

  it.each([
    [{ bodyTilt: 30 }, ['bodyHorizontal']],
    [{ bodyTilt: -30 }, ['bodyHorizontal']],
    [{ hipBend: 60 }, ['bodyStraight']],
    [{ elbowBend: 70 }, ['armsStraight']],
    [{ hands: 'below' as const }, ['handsAbove']],
  ])('rejects %o', (opts, keys) => {
    const check = ev(leverPose(opts))
    expect(check?.inPosition).toBe(false)
    for (const key of keys) expect(failed(check)).toContain(key)
  })

  it('a slightly low lever passes in easy mode only', () => {
    const pose = leverPose({ bodyTilt: 18 })
    expect(ev(pose, 'easy')?.inPosition).toBe(true)
    expect(ev(pose, 'normal')?.inPosition).toBe(false)
    expect(ev(pose, 'strict')?.inPosition).toBe(false)
  })

  it('requires the bar side of the body to be visible', () => {
    const pose = leverPose({ hide: [SIDES.left.wrist, SIDES.right.wrist] })
    expect(ev(pose)).toBeNull()
    expect(HOLDS.frontlever.checkFraming(pose).missing).toContain('wrist')
  })
})

describe('planche', () => {
  const ev = (pose = leverPose({ hands: 'below' }), s: 'easy' | 'normal' | 'strict' = 'normal') =>
    HOLDS.planche.evaluate(pose, SIDE_ASPECT, s)

  it('accepts a clean planche', () => {
    expect(ev()?.inPosition).toBe(true)
  })

  it('rejects a push-up plank (feet on the floor, sloping body)', () => {
    const check = ev(leverPose({ hands: 'below', bodyTilt: 22 }))
    expect(check?.inPosition).toBe(false)
    expect(failed(check)).toEqual(['bodyHorizontal'])
  })

  it('rejects bent arms and hands above the shoulders', () => {
    expect(failed(ev(leverPose({ hands: 'below', elbowBend: 70 })))).toContain('armsStraight')
    expect(failed(ev(leverPose({ hands: 'above' })))).toContain('handsBelow')
  })

  it('a front lever is not a planche and vice versa', () => {
    expect(HOLDS.planche.evaluate(leverPose(), SIDE_ASPECT, 'easy')?.inPosition).toBe(false)
    expect(HOLDS.frontlever.evaluate(leverPose({ hands: 'below' }), SIDE_ASPECT, 'easy')?.inPosition).toBe(false)
  })
})

describe('planche stages', () => {
  const tuck = (o = {}) => plancheStagePose(o)
  const adv = (o = {}) => plancheStagePose({ hipAngle: 95, kneeAngle: 90, torsoTilt: 0, ...o })
  const ev = (id: 'tuckplanche' | 'advtuckplanche' | 'planche', pose: ReturnType<typeof tuck>, s: 'easy' | 'normal' | 'strict' = 'normal') =>
    HOLDS[id].evaluate(pose, SIDE_ASPECT, s)

  it('accepts a clean tuck planche, on both sides', () => {
    expect(ev('tuckplanche', tuck())?.inPosition).toBe(true)
    expect(ev('tuckplanche', tuck({ side: 'right' }))?.inPosition).toBe(true)
    expect(ev('tuckplanche', tuck())?.criteria.map((c) => c.key)).toEqual([
      'torsoHorizontal',
      'kneesBent',
      'feetUp',
      'armsStraight',
      'handsBelow',
    ])
  })

  it('accepts a clean advanced tuck planche', () => {
    expect(ev('advtuckplanche', adv())?.inPosition).toBe(true)
    expect(ev('advtuckplanche', adv())?.criteria.map((c) => c.key)).toEqual([
      'torsoHorizontal',
      'hipsOpen',
      'kneesBent',
      'feetUp',
      'armsStraight',
      'handsBelow',
    ])
  })

  it('tells the three stages apart', () => {
    // Tuck: hips closed, so not an advanced tuck; legs bent, so not a full planche.
    expect(failed(ev('advtuckplanche', tuck()))).toEqual(['hipsOpen'])
    expect(ev('planche', tuck())?.inPosition).toBe(false)
    // Advanced tuck: knees still bent, so not a full planche.
    expect(ev('planche', adv())?.inPosition).toBe(false)
    // Full planche: straight legs are not a tuck.
    const full = leverPose({ hands: 'below' })
    expect(failed(ev('tuckplanche', full))).toContain('kneesBent')
    expect(failed(ev('advtuckplanche', full))).toContain('kneesBent')
    expect(ev('planche', full)?.inPosition).toBe(true)
  })

  it('a harder advanced tuck also counts as a tuck', () => {
    expect(ev('tuckplanche', adv())?.inPosition).toBe(true)
  })

  it.each([
    ['tuckplanche', { feetDown: true }, 'feetUp'],
    ['tuckplanche', { torsoTilt: -45 }, 'torsoHorizontal'],
    ['tuckplanche', { elbowBend: 70 }, 'armsStraight'],
    ['advtuckplanche', { feetDown: true }, 'feetUp'],
    ['advtuckplanche', { torsoTilt: -28 }, 'torsoHorizontal'],
    ['advtuckplanche', { hipAngle: 60 }, 'hipsOpen'],
    ['advtuckplanche', { elbowBend: 70 }, 'armsStraight'],
  ] as const)('%s rejects %o (%s)', (id, opts, key) => {
    const pose = id === 'tuckplanche' ? tuck(opts) : adv(opts)
    const check = ev(id, pose)
    expect(check?.inPosition).toBe(false)
    expect(failed(check)).toContain(key)
  })

  it('a back tilted by 25° is a tuck, but too much for an advanced tuck', () => {
    expect(ev('tuckplanche', tuck({ torsoTilt: -25 }))?.inPosition).toBe(true)
    expect(failed(ev('advtuckplanche', adv({ torsoTilt: -25 })))).toEqual(['torsoHorizontal'])
  })

  it('strictness moves the advanced tuck hip boundary', () => {
    const pose = adv({ hipAngle: 72, kneeAngle: 70 })
    expect(ev('advtuckplanche', pose, 'easy')?.inPosition).toBe(true)
    expect(ev('advtuckplanche', pose, 'normal')?.inPosition).toBe(false)
  })

  it('a crouch with bent arms (crow pose) is not a tuck planche', () => {
    expect(ev('tuckplanche', tuck({ elbowBend: 90, feetDown: true }))?.inPosition).toBe(false)
  })

  it('needs the knees to be visible', () => {
    const pose = tuck({ hide: [25, 26] })
    expect(ev('tuckplanche', pose)).toBeNull()
    expect(HOLDS.tuckplanche.checkFraming(pose)).toEqual({ ok: false, missing: ['knee'] })
    expect(HOLDS.advtuckplanche.checkFraming(adv()).ok).toBe(true)
  })
})

describe('handstand', () => {
  const ev = (pose = handstandPose(), s: 'easy' | 'normal' | 'strict' = 'normal') =>
    HOLDS.handstand.evaluate(pose, SIDE_ASPECT, s)

  it('accepts a clean handstand', () => {
    expect(ev()?.inPosition).toBe(true)
    expect(ev(handstandPose({ side: 'right' }))?.inPosition).toBe(true)
  })

  it.each([
    [{ bodyTilt: 35 }, ['bodyVertical']],
    [{ hipBend: 70 }, ['bodyStraight']],
    [{ elbowBend: 70 }, ['armsStraight']],
    [{ upright: true }, ['upsideDown']],
  ])('rejects %o', (opts, keys) => {
    const check = ev(handstandPose(opts))
    expect(check?.inPosition).toBe(false)
    for (const key of keys) expect(failed(check)).toContain(key)
  })

  it('a slight banana passes in easy mode but not in strict mode', () => {
    const pose = handstandPose({ bodyTilt: 12 })
    expect(ev(pose, 'easy')?.inPosition).toBe(true)
    expect(ev(pose, 'strict')?.inPosition).toBe(false)
  })
})

describe('human flag', () => {
  const ev = (pose = humanFlagPose(), s: 'easy' | 'normal' | 'strict' = 'normal') =>
    HOLDS.humanflag.evaluate(pose, SIDE_ASPECT, s)

  it('accepts a clean flag', () => {
    expect(ev()?.inPosition).toBe(true)
    expect(ev()?.criteria.map((c) => c.key)).toEqual(['bodyHorizontal', 'bodyStraight', 'armsStraight', 'armsStacked'])
  })

  it.each([
    [{ bodyTilt: 35 }, ['bodyHorizontal']],
    [{ hipBend: 70 }, ['bodyStraight']],
    [{ stacked: false }, ['armsStacked']],
  ])('rejects %o', (opts, keys) => {
    const check = ev(humanFlagPose(opts))
    expect(check?.inPosition).toBe(false)
    for (const key of keys) expect(failed(check)).toContain(key)
  })

  it('needs both sides of the body', () => {
    const pose = humanFlagPose({ hide: [SIDES.left.elbow] })
    expect(ev(pose)).toBeNull()
    expect(HOLDS.humanflag.checkFraming(pose)).toEqual({ ok: false, missing: ['elbow'] })
    expect(HOLDS.humanflag.checkFraming(humanFlagPose()).ok).toBe(true)
  })

  it('a side-view pose (one side hidden) is not usable', () => {
    expect(ev(leverPose())).toBeNull()
  })
})

describe('robustness', () => {
  const cases = [
    ['lsit', () => lsitPose()],
    ['frontlever', () => leverPose()],
    ['planche', () => leverPose({ hands: 'below' })],
    ['tuckplanche', () => plancheStagePose()],
    ['advtuckplanche', () => plancheStagePose({ hipAngle: 95, kneeAngle: 90, torsoTilt: 0 })],
    ['handstand', () => handstandPose()],
    ['humanflag', () => humanFlagPose()],
  ] as const

  it.each(cases)('%s survives small landmark noise', (id, make) => {
    const random = seededRandom(7)
    let ok = 0
    for (let i = 0; i < 50; i++) if (HOLDS[id].evaluate(jitter(make(), 0.004, random), SIDE_ASPECT, 'normal')?.inPosition) ok++
    expect(ok).toBeGreaterThanOrEqual(45)
  })

  it.each(cases)('%s returns null for an empty frame', (id) => {
    const empty = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0 }))
    expect(HOLDS[id].evaluate(empty, SIDE_ASPECT, 'normal')).toBeNull()
    expect(HOLDS[id].checkFraming(empty).ok).toBe(false)
  })

  it('side-view holds do not accept each other (no cross-talk)', () => {
    // The user picks the hold before starting, so only confusions between
    // side-view holds filmed the same way would matter. The one intended
    // overlap: an advanced tuck (harder) also counts as a tuck.
    const sideHolds = HOLD_IDS.filter((id) => HOLDS[id].view === 'side')
    const accepted = (pose: ReturnType<typeof lsitPose>) =>
      sideHolds.filter((id) => HOLDS[id].evaluate(pose, SIDE_ASPECT, 'normal')?.inPosition)
    for (const [id, make] of cases.filter(([h]) => h !== 'humanflag')) {
      expect(accepted(make())).toEqual(id === 'advtuckplanche' ? ['tuckplanche', 'advtuckplanche'] : [id])
    }
  })

  it('keeps the nose out of the checks', () => {
    const pose = lsitPose()
    pose[LM.nose] = { ...pose[LM.nose], visibility: 0 }
    expect(HOLDS.lsit.evaluate(pose, SIDE_ASPECT, 'normal')?.inPosition).toBe(true)
  })
})
