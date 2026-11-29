import { describe, expect, it } from 'vitest'
import type { FirstResponse, RestResponse } from '../shared/types'
import { CELEBRATION, fadeInLevel, fadeOutLevel, fadeTicks } from './celebration'
import { FRAMES, initialState, nudgeMs, reduce } from './reducer'
import type { Action, Effect, State } from './types'

const REST: RestResponse = {
  title: 'Pack for the trip',
  why: "so 6 am you isn't panicking",
  lang: 'en',
  source: 'mock',
  ms: 10,
  steps: [
    { text: 'Put the phone down', smaller: ['Lock the screen', 'Put it face down'], estSec: 10 },
    { text: 'Open the suitcase', smaller: ['Find the suitcase', 'Unzip it'], estSec: 60 },
    { text: 'Put in socks', smaller: ['Open the drawer', 'Grab 3 pairs'], estSec: 400 },
    { text: 'Put in a shirt', smaller: ['Pick one shirt', 'Fold it'], estSec: 60 },
    { text: 'Put in the charger', smaller: ['Unplug it', 'Coil the cable'], estSec: 60 },
  ],
}
const FIRST: FirstResponse = {
  title: 'Pack for the trip',
  why: "so 6 am you isn't panicking",
  lang: 'en',
  first: { text: 'Stand up', smaller: [], estSec: 15 },
  needsUp: false,
  source: 'mock',
  ms: 5,
}
const SIT: FirstResponse = { ...FIRST, first: { text: 'Sit up', smaller: [], estSec: 10 }, needsUp: true }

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
  /** 07: twinkle frames, then the DONE hold ends → the next step (fading in). */
  celebrate() {
    for (let i = 0; i < FRAMES - 1; i++) this.fire('anim')
    this.fire('hold')
  }
  finishFade() {
    while (this.s.fadeIn) this.fire('fade')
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
    expect(h.s.plan!.steps[0].estSec).toBe(15)
    expect(h.s.plan!.steps[0].smaller).toEqual(REST.steps[0].smaller)

    for (let i = 0; i < 4; i++) {
      h.do({ type: 'TAP' })
      expect(h.s.screen).toBe('celebrate')
      h.do({ type: 'TAP' }) // tap-lock during the DONE hold (F-11)
      h.do({ type: 'SWIPE_UP' })
      expect(h.s.screen).toBe('celebrate')
      h.celebrate()
      expect(h.s.screen).toBe('step')
      expect(h.s.fadeIn).not.toBeNull()
      h.finishFade()
      expect(h.s.index).toBe(i + 1)
      expect(h.s.showWhy).toBe(false)
    }
    h.do({ type: 'TAP' })
    expect(h.s.screen).toBe('rolling')
    for (let i = 0; i < FRAMES - 1; i++) h.fire('anim')
    expect(h.s.screen).toBe('rolling') // no repeat, holds
    h.fire('rollEnd')
    expect(h.s.screen).toBe('oneMore')

    h.do({ type: 'TAP' })
    expect(h.s.screen).toBe('thinking')
    const om = h.last('callRest')!
    expect(om.purpose).toBe('oneMore')
    expect(om.body.doneSteps).toHaveLength(5)
    h.do({ type: 'PLAN_READY', req: om.req, purpose: 'oneMore', res: { ...REST, steps: [{ text: 'Zip it', smaller: [], estSec: 20 }] } })
    expect(h.s.screen).toBe('step')
    expect(h.s.index).toBe(5)
    h.do({ type: 'TAP' })
    expect(h.s.screen).toBe('celebrate')
    h.celebrate()
    expect(h.s.screen).toBe('oneMore') // no next step → cut, no crossfade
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
    h.celebrate()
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

  it("empty final → didn't hear", () => {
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

describe('celebration crossfade (F-05 / F-11)', () => {
  it('O0: in and out change on the same tick, ≈0.67 s', () => {
    expect(CELEBRATION).toMatchObject({ DONE_HOLD_MS: 1200, CROSSFADE_STEP_MS: 166, CROSSFADE_LEAD_STEPS: 0 })
    const ticks = Array.from({ length: fadeTicks() + 1 }, (_, k) => [fadeInLevel(k), fadeOutLevel(k)])
    expect(ticks).toEqual([
      [1, 3],
      [2, 2],
      [3, 1],
      [4, 0],
    ])
    expect((fadeTicks() + 1) * CELEBRATION.CROSSFADE_STEP_MS).toBeCloseTo(664)
  })

  it('lead n: next step starts n ticks earlier', () => {
    expect(fadeOutLevel(0, 1)).toBe(4)
    expect(fadeOutLevel(1, 1)).toBe(3)
    expect(fadeTicks(1)).toBe(4)
  })

  it('taps are accepted once the fade starts and complete the new step', () => {
    const h = atStep(1)
    h.do({ type: 'TAP' })
    expect(h.s.timers.hold).toBeDefined()
    h.celebrate()
    expect(h.s.fadeIn?.tick).toBe(0)
    expect(h.s.index).toBe(2)
    h.do({ type: 'TAP' }) // mid-fade
    expect(h.s.screen).toBe('celebrate')
    expect(h.s.index).toBe(3)
    expect(h.s.fadeIn).toBeNull()
    expect(h.s.timers.fade).toBeUndefined() // the old fade can't tick on top of the new scene
  })
})

describe('lying flow (F-10 / F-21)', () => {
  function lyingTask(res: FirstResponse) {
    const h = new Harness()
    h.do({ type: 'POSTURE', posture: 'lying' })
    speak(h, 'pack for my trip')
    expect(h.s.screen).toBe('thinking') // 13, waiting for first only
    const f = h.last('callFirst')!
    expect(f.body.posture).toBe('lying')
    expect(h.last('callRest')).toBeUndefined()
    h.do({ type: 'FIRST_READY', req: f.req, res })
    const r = h.last('callRest')!
    expect(r.body.firstFixed).toBe(res.first.text) // sequential
    expect(r.body.posture).toBe('lying')
    return { h, req: f.req }
  }

  it('needsUp → 04 Sit up, countdown after 2 s, SAT_UP → NICE YOISHO → step 2', () => {
    const { h, req } = lyingTask(SIT)
    expect(h.s.screen).toBe('step')
    expect(h.s.plan!.sitUpFirst).toBe(true)
    expect(h.s.sitUp.phase).toBe('wait')
    expect(h.fx.find(e => e.type === 'timer' && e.key === 'cd')).toMatchObject({ ms: 2000 })

    h.do({ type: 'TAP' }) // F-12: ignored while lying
    expect(h.s.index).toBe(0)

    h.fire('cd')
    expect(h.s.sitUp).toEqual({ phase: 'count', n: 3 })
    h.fire('cd')
    expect(h.s.sitUp.n).toBe(2)
    h.do({ type: 'PLAN_READY', req, purpose: 'plan', res: { ...REST, steps: [SIT.first, ...REST.steps.slice(1)] } })
    expect(h.s.plan!.sitUpFirst).toBe(true)

    h.do({ type: 'POSTURE', posture: 'upright' })
    h.do({ type: 'SAT_UP' })
    expect(h.s.screen).toBe('niceYoisho')
    expect(h.s.timers.cd).toBeUndefined()
    h.do({ type: 'TAP' })
    expect(h.s.screen).toBe('niceYoisho')
    for (let i = 0; i < FRAMES; i++) h.fire('anim')
    expect(h.s.screen).toBe('step')
    expect(h.s.index).toBe(1)
    expect(h.s.plan!.steps[1].text).toBe('Open the suitcase')
  })

  it('SIT UP! then 8 s → "Not yet?"; a tap counts again (F-12 exception), no auto repeat', () => {
    const { h } = lyingTask(SIT)
    h.fire('cd')
    h.fire('cd')
    h.fire('cd')
    h.fire('cd')
    expect(h.s.sitUp.phase).toBe('go')
    expect(h.fx.filter(e => e.type === 'timer' && e.key === 'notYet').at(-1)).toMatchObject({ ms: 8000 })
    h.fire('notYet')
    expect(h.s.sitUp.phase).toBe('notYet')
    expect(h.s.timers.cd).toBeUndefined() // no automatic repeat
    h.do({ type: 'TAP' }) // posture still lying, but this tap counts
    expect(h.s.sitUp).toEqual({ phase: 'count', n: 3 })
    expect(h.s.index).toBe(0)
  })

  it('swipe down skips the sit-up step', () => {
    const { h } = lyingTask(SIT)
    h.do({ type: 'SWIPE_DOWN' })
    expect(h.s.screen).toBe('celebrate')
    expect(h.s.index).toBe(1)
  })

  it('needsUp false → normal step 1 doable lying, no Sit up', () => {
    const { h } = lyingTask({ ...FIRST, first: { text: 'Open the chat', smaller: [], estSec: 20 }, needsUp: false })
    expect(h.s.screen).toBe('step')
    expect(h.s.plan!.sitUpFirst).toBe(false)
    expect(h.s.timers.cd).toBeUndefined()
    h.do({ type: 'TAP' })
    expect(h.s.screen).toBe('celebrate')
  })

  it('auto-detect off → normal parallel flow even if lying', () => {
    const h = new Harness()
    h.do({ type: 'SETTINGS', settings: { lang: 'auto', autoSitUp: false, nudge: 'auto' }, uiLang: 'en' })
    h.do({ type: 'POSTURE', posture: 'lying' })
    h.do({ type: 'TEXT_SUBMIT', text: 'x' })
    expect(h.s.screen).toBe('thinking')
    expect(h.last('callRest')!.body.posture).toBe('unknown')
    expect(h.last('callFirst')!.body.posture).toBe('unknown')
  })
})

function atStep(n = 1) {
  const h = new Harness()
  h.do({ type: 'TEXT_SUBMIT', text: 'x' })
  const r = h.last('callRest')!
  h.do({ type: 'PLAN_READY', req: r.req, purpose: 'plan', res: REST })
  for (let i = 0; i < n; i++) {
    h.do({ type: 'TAP' })
    h.celebrate()
    h.finishFade()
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

  it('nudge after 2 × estSec, clamped 60–600 s; missing → 300 s', () => {
    expect(nudgeMs({ text: '', smaller: [], estSec: 10 })).toBe(60_000)
    expect(nudgeMs({ text: '', smaller: [], estSec: 90 })).toBe(180_000)
    expect(nudgeMs({ text: '', smaller: [], estSec: 400 })).toBe(600_000)
    expect(nudgeMs({ text: '', smaller: [], estSec: 0 })).toBe(300_000)
    expect(nudgeMs(undefined)).toBe(300_000)
  })

  it('nudge fires once', () => {
    const h = atStep(1) // estSec 60 → 120 s
    const t = h.fx.filter(e => e.type === 'timer' && e.key === 'nudge').at(-1) as Extract<Effect, { type: 'timer' }>
    expect(t.ms).toBe(120_000)
    h.fire('nudge')
    expect(h.s.mode).toBe('nudge')
    expect(h.s.nudged).toBe(true)
    expect(h.s.timers.nudge).toBeUndefined()
  })

  it('nudge off → no timer', () => {
    const h = new Harness()
    h.do({ type: 'SETTINGS', settings: { lang: 'auto', autoSitUp: true, nudge: 'off' }, uiLang: 'en' })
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
  it('double tap still exits during the celebration lock (a tap just before it completed a step)', () => {
    const h = atStep(1)
    h.do({ type: 'TAP' })
    expect(h.s.screen).toBe('celebrate')
    h.do({ type: 'DOUBLE_TAP' })
    expect(h.s.screen).toBe('bye')
    h.fire('bye')
    expect(h.last('exitDialog')).toBeTruthy()
  })

  it('AI rest after a fallback first replaces title, why and step 1', () => {
    const h = new Harness()
    h.do({ type: 'TEXT_SUBMIT', text: 'pack' })
    const f = h.last('callFirst')!
    h.do({ type: 'FIRST_READY', req: f.req, res: { ...FIRST, title: 'Pack', why: 'Just get your body moving', source: 'fallback' } })
    h.do({ type: 'PLAN_READY', req: f.req, purpose: 'plan', res: { ...REST, source: 'ai' } })
    expect(h.s.plan!.title).toBe('Pack for the trip')
    expect(h.s.plan!.why).toBe(REST.why)
    expect(h.s.plan!.steps[0].text).toBe('Put the phone down')
  })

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
