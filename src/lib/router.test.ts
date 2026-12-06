import { describe, expect, it } from 'vitest'
import { parseRoute, routeToHash, type Route } from './router'

describe('hash router', () => {
  it.each<[string, Route]>([
    ['', { name: 'home' }],
    ['#', { name: 'home' }],
    ['#/', { name: 'home' }],
    ['#/history', { name: 'history' }],
    ['#history', { name: 'history' }],
    ['#/settings/', { name: 'settings' }],
    ['#/guide', { name: 'guide' }],
    ['#/session/pushup', { name: 'session', exercise: 'pushup' }],
    ['#/session/pullup', { name: 'session', exercise: 'pullup' }],
    ['#/session/lsit', { name: 'session', exercise: 'lsit' }],
    ['#/session/humanflag', { name: 'session', exercise: 'humanflag' }],
    ['#/session/tuckplanche', { name: 'session', exercise: 'tuckplanche' }],
    ['#/session/advtuckplanche', { name: 'session', exercise: 'advtuckplanche' }],
    ['#/session/squat', { name: 'home' }],
    ['#/session/toString', { name: 'home' }],
    ['#/session', { name: 'home' }],
    ['#/nope', { name: 'home' }],
  ])('parses "%s"', (hash, route) => {
    expect(parseRoute(hash)).toEqual(route)
  })

  it.each<Route>([
    { name: 'home' },
    { name: 'history' },
    { name: 'settings' },
    { name: 'guide' },
    { name: 'session', exercise: 'situp' },
    { name: 'session', exercise: 'frontlever' },
    { name: 'session', exercise: 'planche' },
  ])('round-trips %o', (route) => {
    expect(parseRoute(routeToHash(route))).toEqual(route)
  })
})
