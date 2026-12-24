import { describe, expect, it } from 'vitest'
import { en } from './en'
import { fr } from './fr'
import { createTranslator, detectLanguage, interpolate } from './index'

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).toSorted()

describe('message catalogues', () => {
  it('French and English define exactly the same keys', () => {
    expect(Object.keys(fr).toSorted()).toEqual(Object.keys(en).toSorted())
  })

  it.each(Object.keys(en))('"%s" is translated in both languages with the same placeholders', (key) => {
    const k = key as keyof typeof en
    expect(en[k].trim()).not.toBe('')
    expect(fr[k].trim()).not.toBe('')
    expect(placeholders(fr[k])).toEqual(placeholders(en[k]))
  })

  it('every plural key has both forms', () => {
    const keys = Object.keys(en)
    const ones = keys.filter((k) => k.endsWith('_one')).map((k) => k.replace(/_one$/, ''))
    const others = keys.filter((k) => k.endsWith('_other')).map((k) => k.replace(/_other$/, ''))
    expect(ones.length).toBeGreaterThan(0)
    expect(ones.toSorted()).toEqual(others.toSorted())
  })

  it('French strings are not accidentally left in English', () => {
    // Words that are genuinely the same in both languages.
    const sameInBoth = new Set([
      'app.name',
      'exercise.jumpingjack',
      'exercise.lsit',
      'exercise.frontlever',
      'exercise.tuckplanche',
      'home.holdsTitle', 'tab.help', 'session.pause', 'settings.seconds', 'settings.version',
      // Exercise library and custom workouts
      'focus.cardio', 'gear.parallettes', 'workouts.minutes', 'workout.reps_one', 'workout.reps_other', 'exercise.squat', 'exercise.superman', 'exercise.burpee', 'exercise.climber', 'exercise.deadbug', 'exercise.birddog'])
    const identical = Object.keys(en).filter(
      (k) => en[k as keyof typeof en] === fr[k as keyof typeof fr] && !sameInBoth.has(k),
    )
    expect(identical).toEqual([])
  })
})

describe('interpolate', () => {
  it('replaces placeholders and keeps unknown ones', () => {
    expect(interpolate('{a} + {b} = {c}', { a: 1, b: 'two' })).toBe('1 + two = {c}')
    expect(interpolate('no params')).toBe('no params')
  })
})

describe('createTranslator', () => {
  it('translates with parameters', () => {
    expect(createTranslator('fr').t('session.target', { n: 20 })).toBe('Objectif 20')
    expect(createTranslator('en').t('session.target', { n: 20 })).toBe('Target 20')
  })

  it('uses the right plural rules (0 is singular in French, plural in English)', () => {
    const fr_ = createTranslator('fr')
    const en_ = createTranslator('en')
    expect(fr_.tn('history.week', 0)).toBe('Cette semaine · 0 rep')
    expect(fr_.tn('history.week', 2)).toBe('Cette semaine · 2 reps')
    expect(en_.tn('history.week', 0)).toBe('This week · 0 reps')
    expect(en_.tn('history.week', 1)).toBe('This week · 1 rep')
  })

  it('formats numbers with the locale decimal separator', () => {
    expect(createTranslator('fr').num(2.34)).toBe('2,3')
    expect(createTranslator('en').num(2.34)).toBe('2.3')
  })
})

describe('detectLanguage', () => {
  it.each([
    [['fr-FR', 'en-US'], 'fr'],
    [['fr'], 'fr'],
    [['en-GB'], 'en'],
    [['de-DE', 'fr-CA'], 'fr'],
    [['es-ES'], 'en'],
    [[], 'en'],
  ])('%j -> %s', (prefs, lang) => {
    expect(detectLanguage(prefs)).toBe(lang)
  })
})
