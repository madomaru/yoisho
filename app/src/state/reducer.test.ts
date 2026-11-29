import { describe, expect, it } from 'vitest'
import type { FirstResponse, RestResponse } from '../shared/types'
import { FRAMES, initialState, reduce } from './reducer'
import type { Action, Effect, State } from './types'

const REST: RestResponse = {
  title: 'Pack for the trip',
  why: "so 6 am you isn't panicking",
  lang: 'en',
  source: 'mock',
  ms: 10,
  steps: [
    { text: 'Put the phone down', smaller: ['Lock the screen', 'Put it face down'] },
    { text: 'Open the suitcase', smaller: ['Find the suitcase', 'Unzip it'] },
    { text: 'Put in socks', smaller: ['Open the drawer', 'Grab 3 pairs'] },
    { text: 'Put in a shirt', smaller: ['Pick one shirt', 'Fold it'] },
    { text: 'Put in the charger', smaller: ['Unplug it', 'Coil the cable'] },
  ],
}
const FIRST: FirstResponse = {
  title: 'Pack for the trip',
  why: "so 6 am you isn't panicking",
  lang: 'en',
  first: { text: 'Stand up', smaller: [] },
  source: 'mock',
  ms: 5,
}

class Harness {
  s: State
  fx: Effect[] = []
  constructor(s: State = initialState('en')) {
    this.s = s
  }
  do(a: Action) {
    const r = reduce(this.s, a)
    this.s = r.state
    this.fx.push(...r.effects)
    return r.effects
  }
  /** Fire the current timer `key` (as main.ts would after `ms`). */
  fire(key: string) {
    const t = this.s.timers[key]
    if (t === undefined) throw new Error(`timer ${key} not armed (screen ${this.s.screen})`)
    return this.do({ type: 'TICK', key, token: t })
  }
  runAnim() {
    for (let i = 0; i < FRAMES; i++) this.fire('anim')
  }
  last<T extends Effect['type']>(type: T) {
    return [...this.fx].reverse().find(e => e.type === type) as Extract<Effect, { type: T }> | undefined
  }
}

function speak(h: Harness, text: string) {
  h.do({ type: 'HOLD_START' })
  expect(h.s.screen).toBe('listening')
  h.do({ type: 'HOLD_END' })
  expect(h.s.screen).toBe('listening') // release does nothing (F-01 revised)
  h.do({ type: 'TRANSCRIPT_PARTIAL', text: text.slice(0, 4) })
  expect(h.s.listen?.partial).toBe(text.slice(0, 4))
  h.do({ type: 'TAP' })
  expect(h.last('finishMic')).toBeTruthy()
  h.do({ type: 'TRANSCRIPT_FINAL', text, lang: 'en' })
}

describe('main flow', () => {
  it('speak → thinking → steps → tap ×5 → rolling → one more', () => {
    const h = new Harness()
    speak(h, 'pack for my trip')
    expect(h.s.screen).toBe('thinking')
    const first = h.last('callFirst')!
    const rest = h.last('callRest')!
    expect(first.body.part).toBe('first')
    expect(rest.body.part).toBe('rest')

    h.do({ type: 'FIRST_READY', req: first.req, res: FIRST })
    expect(h.s.screen).toBe('step')
    expect(h.s.showWhy).toBe(true)
    expect(h.s.plan!.steps[0].text).toBe('Stand up')

    h.do({ type: 'PLAN_READY', req: rest.req, purpose: 'plan', res: REST })
    expect(h.s.plan!.steps).toHaveLength(5)
    expect(h.s.plan!.steps[0].text).toBe('Stand up') // first text kept
    expect(h.s.plan!.steps[0].smaller).toEqual(REST.steps[0].smaller)

    for (let i = 0; i < 4; i++) {
      h.do({ type: 'TAP' })
      expect(h.s.screen).toBe('celebrate')
      h.do({ type: 'TAP' }) // tap-lock F-11
      h.do({ type: 'DOUBLE_TAP' })
      expect(h.s.screen).toBe('celebrate')
      h.runAnim()
      expect(h.s.screen).toBe('step')
      expect(h.s.index).toBe(i + 1)
      expect(h.s.showWhy).toBe(false)
    }
    h.do({ type: 'TAP' })
    expect(h.s.screen).toBe('rolling')
    h.runAnim()
    expect(h.s.screen).toBe('rolling') // no repeat, holds
    h.fire('rollEnd')
    expect(h.s.screen).toBe('oneMore')

    h.do({ type: 'TAP' })
    expect(h.s.screen).toBe('thinking')
    const om = h.last('callRest')!
    expect(om.purpose).toBe('oneMore')
    expect(om.body.doneSteps).toHaveLength(5)
    h.do({ type: 'PLAN_READY', req: om.req, purpose: 'oneMore', res: { ...REST, steps: [{ text: 'Zip it', smaller: [] }] } })
    expect(h.s.screen).toBe('step')
    expect(h.s.index).toBe(5)
    h.do({ type: 'TAP' })
    expect(h.s.screen).toBe('celebrate')
    h.runAnim()
    expect(h.s.screen).toBe('oneMore')
    h.fire('blank')
    expect(h.s.screen).toBe('blank')
  })

  it('rest before first: uses rest, ignores late first', () => {
    const h = new Harness()
    h.do({ type: 'TEXT_SUBMIT', text: 'wash the dishes' })
    const rest = h.last('callRest')!
    h.do({ type: 'PLAN_READY', req: rest.req, purpose: 'plan', res: REST })
    expect(h.s.screen).toBe('step')
    h.do({ type: 'FIRST_READY', req: rest.req, res: FIRST })
    expect(h.s.plan!.steps[0].text).toBe('Put the phone down')
  })

  it('step 2 before rest arrives → thinking, then continues', () => {
    const h = new Harness()
    h.do({ type: 'TEXT_SUBMIT', text: 'x' })
    const f = h.last('callFirst')!
    h.do({ type: 'FIRST_READY', req: f.req, res: FIRST })
    h.do({ type: 'TAP' })
    h.runAnim()
    expect(h.s.screen).toBe('thinking')
    expect(h.s.thinkingFor).toBe('next')
    h.do({ type: 'PLAN_READY', req: f.req, purpose: 'plan', res: REST })
    expect(h.s.screen).toBe('step')
    expect(h.s.index).toBe(1)
  })

  it('drops stale responses', () => {
    const h = new Harness()
    h.do({ type: 'TEXT_SUBMIT', text: 'a' })
    const old = h.last('callRest')!.req
    h.do({ type: 'TEXT_SUBMIT', text: 'b' })
    h.do({ type: 'PLAN_READY', req: old, purpose: 'plan', res: REST })
    expect(h.s.screen).toBe('thinking')
  })

  it('empty final → didn\'t hear', () => {
    const h = new Harness()
    h.do({ type: 'HOLD_START' })
    h.do({ type: 'TAP' })
    h.do({ type: 'TRANSCRIPT_FINAL', text: '  ', lang: null })
    expect(h.s.screen).toBe('didntHear')
    h.do({ type: 'HOLD_START' })
    expect(h.s.screen).toBe('listening')
  })

  it('swipe down cancels listening → idle', () => {
    const h = new Harness()
    h.do({ type: 'HOLD_START' })
    h.do({ type: 'SWIPE_DOWN' })
    expect(h.s.screen).toBe('idle')
    expect(h.last('cancelMic')).toBeTruthy()
  })
})

describe('lying flow', () => {
  it('shows Sit up instantly, ignores taps, SAT_UP → NICE YOISHO → step 2', () => {
    const h = new Harness()
    h.do({ type: 'POSTURE', posture: 'lying' })
    speak(h, 'pack for my trip')
    expect(h.s.screen).toBe('step')
    expect(h.s.plan!.sitUpFirst).toBe(true)
    expect(h.s.plan!.steps[0].text).toBe('Sit up')
    expect(h.last('callFirst')).toBeUndefined()
    const rest = h.last('callRest')!
    expect(rest.body.firstFixed).toBe('Sit up')
    expect(rest.body.posture).toBe('lying')

    h.do({ type: 'TAP' }) // F-12
    expect(h.s.screen).toBe('step')
    expect(h.s.index).toBe(0)

    h.do({ type: 'PLAN_READY', req: rest.req, purpose: 'plan', res: { ...REST, steps: [{ text: 'Sit up', smaller: [] }, ...REST.steps.slice(1)] } })
    expect(h.s.plan!.sitUpFirst).toBe(true)

    h.do({ type: 'POSTURE', posture: 'upright' })
    h.do({ type: 'SAT_UP' })
    expect(h.s.screen).toBe('niceYoisho')
    h.do({ type: 'TAP' })
    expect(h.s.screen).toBe('niceYoisho')
    h.runAnim()
    expect(h.s.screen).toBe('step')
    expect(h.s.index).toBe(1)
    expect(h.s.plan!.steps[1].text).toBe('Open the suitcase')
  })

  it('auto-detect off → normal thinking flow even if lying', () => {
    const h = new Harness()
    h.do({ type: 'SETTINGS', settings: { lang: 'auto', autoSitUp: false, nudgeMin: 5 }, uiLang: 'en' })
    h.do({ type: 'POSTURE', posture: 'lying' })
    h.do({ type: 'TEXT_SUBMIT', text: 'x' })
    expect(h.s.screen).toBe('thinking')
    expect(h.last('callRest')!.body.posture).toBe('unknown')
  })
})

function atStep(n = 1) {
  const h = new Harness()
  h.do({ type: 'TEXT_SUBMIT', text: 'x' })
  const r = h.last('callRest')!
  h.do({ type: 'PLAN_READY', req: r.req, purpose: 'plan', res: REST })
  for (let i = 0; i < n; i++) {
    h.do({ type: 'TAP' })
    h.runAnim()
  }
  return h
}

describe('undo / smaller / nudge', () => {
  it('undo goes back one step and clears after 1 s', () => {
    const h = atStep(2)
    expect(h.s.index).toBe(2)
    h.do({ type: 'SWIPE_UP' })
    expect(h.s.index).toBe(1)
    expect(h.s.mode).toBe('undone')
    h.fire('undone')
    expect(h.s.mode).toBe('normal')
  })

  it('undo on first step does nothing', () => {
    const h = atStep(0)
    h.do({ type: 'SWIPE_UP' })
    expect(h.s.index).toBe(0)
    expect(h.s.mode).toBe('normal')
  })

  it('smaller walks the parts, then the step counts done', () => {
    const h = atStep(1)
    h.do({ type: 'SWIPE_DOWN' })
    expect(h.s.mode).toBe('smaller')
    expect(h.s.smallerIdx).toBe(0)
    h.do({ type: 'TAP' })
    expect(h.s.screen).toBe('step')
    expect(h.s.smallerIdx).toBe(1)
    h.do({ type: 'TAP' })
    expect(h.s.screen).toBe('celebrate')
    expect(h.s.index).toBe(2)
  })

  it('nudge fires once after idle', () => {
    const h = atStep(1)
    const t = h.last('timer')!
    expect(t.key).toBe('nudge')
    expect(t.ms).toBe(5 * 60_000)
    h.fire('nudge')
    expect(h.s.mode).toBe('nudge')
    expect(h.s.nudged).toBe(true)
    expect(h.s.timers.nudge).toBeUndefined()
  })

  it('nudge off → no timer', () => {
    const h = new Harness()
    h.do({ type: 'SETTINGS', settings: { lang: 'auto', autoSitUp: true, nudgeMin: 0 }, uiLang: 'en' })
    h.do({ type: 'TEXT_SUBMIT', text: 'x' })
    const r = h.last('callRest')!
    h.do({ type: 'PLAN_READY', req: r.req, purpose: 'plan', res: REST })
    expect(h.s.timers.nudge).toBeUndefined()
  })

  it('F-07: hold on a step re-plans the remaining steps', () => {
    const h = atStep(2)
    h.do({ type: 'HOLD_START' })
    h.do({ type: 'TAP' })
    h.do({ type: 'TRANSCRIPT_FINAL', text: 'I already packed socks', lang: 'en' })
    expect(h.s.screen).toBe('step')
    const r = h.last('callRest')!
    expect(r.purpose).toBe('extra')
    expect(r.body.doneSteps).toHaveLength(2)
    h.do({ type: 'PLAN_READY', req: r.req, purpose: 'extra', res: { ...REST, steps: REST.steps.slice(0, 3) } })
    expect(h.s.plan!.steps).toHaveLength(5)
    expect(h.s.plan!.steps[2].text).toBe('Put the phone down')
  })
})

describe('bye', () => {
  it('double tap → praise → exit dialog → back to the step on cancel', () => {
    const h = atStep(1)
    h.do({ type: 'DOUBLE_TAP' })
    expect(h.s.screen).toBe('bye')
    h.fire('bye')
    expect(h.last('exitDialog')).toBeTruthy()
    expect(h.s.screen).toBe('step')
    expect(h.s.index).toBe(1)
  })

  it('stale timers are ignored', () => {
    const h = atStep(1)
    h.do({ type: 'TICK', key: 'anim', token: 1 })
    expect(h.s.screen).toBe('step')
  })
})
