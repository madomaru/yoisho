import { describe, expect, it } from 'vitest'
import { initialState, reduce } from '../state/reducer'
import type { Action, State } from '../state/types'
import type { RestResponse } from '../shared/types'
import { fadeLevels } from './config'
import { LAYOUTS, box, innerWidth } from './layouts'
import { fitLine, textWidth } from './measure'
import { Renderer, SerialQueue } from './renderer'
import { ROWS, twinkleFrame, twinkleSplit } from './twinkle'
import { progressText, view } from './view'

const REST: RestResponse = {
  title: 'Pack for the trip',
  why: "so 6 am you isn't panicking",
  lang: 'en',
  source: 'mock',
  ms: 1,
  steps: ['Sit up', 'Open the suitcase on the bed', 'Put in socks', 'Put in a shirt', 'Put in the charger'].map(text => ({
    text,
    smaller: ['part one', 'part two'],
  })),
}

function run(actions: Action[], s: State = initialState('en')) {
  for (const a of actions) s = reduce(s, a).state
  return s
}

function planned(): State {
  const s = run([{ type: 'TEXT_SUBMIT', text: 'pack' }])
  return run([{ type: 'PLAN_READY', req: s.req, purpose: 'plan', res: REST }], s)
}

describe('layouts', () => {
  it('≤5 containers, one capture each, inside 576×288', () => {
    for (const [id, boxes] of Object.entries(LAYOUTS)) {
      expect(boxes.length, id).toBeLessThanOrEqual(5)
      expect(boxes.filter(b => b.capture), id).toHaveLength(1)
      for (const b of boxes) {
        expect(b.x + b.w).toBeLessThanOrEqual(576)
        expect(b.y + b.h).toBeLessThanOrEqual(288)
        expect(b.name.length).toBeLessThanOrEqual(16)
      }
    }
  })
})

describe('view', () => {
  it('progress bar', () => {
    expect(progressText(2, 5)).toBe('■■□□□  2/5')
  })
  it('idle shows only header + hint', () => {
    const v = view(initialState('en'))
    expect(v.texts.header.content).toBe('YOISHO')
    expect(v.texts.body.content.trim()).toBe('')
    expect(v.texts.hint.content).toContain('hold: talk')
  })
  it('step text fits one line', () => {
    const long = 'Open the suitcase and put every single thing you own in it right now'
    expect(textWidth(fitLine(long, 512))).toBeLessThanOrEqual(512)
    let s = run([{ type: 'TEXT_SUBMIT', text: 'pack' }])
    s = run([{ type: 'PLAN_READY', req: s.req, purpose: 'plan', res: { ...REST, steps: REST.steps.map(x => ({ ...x, text: long })) } }], s)
    const v = view(s)
    expect(v.layout).toBe('step')
    expect(textWidth(v.texts.step.content)).toBeLessThanOrEqual(innerWidth(box('step', 'step')))
    expect(v.texts.sub.content).toContain('why:')
  })
  it('lying step uses the sit-up variant', () => {
    const s = run([{ type: 'POSTURE', posture: 'lying' }, { type: 'TEXT_SUBMIT', text: 'pack' }])
    const v = view(s)
    expect(v.texts.step.content).toBe('Sit up')
    expect(v.texts.sub.content).toContain('It counts by itself.')
    expect(v.texts.hint.content).toContain('(sit up)')
  })
  it('ja UI strings', () => {
    expect(view(initialState('ja')).texts.hint.content).toContain('長押し')
  })
})

describe('twinkle', () => {
  it('10 rows, label centred, lines fit', () => {
    for (const full of [false, true])
      for (let f = 0; f < 6; f++) {
        const txt = full ? twinkleSplit(f).left : twinkleFrame(f, 'DONE!', false)
        const lines = txt.split('\n')
        expect(lines).toHaveLength(ROWS)
        if (!full) expect(lines[5]).toContain('DONE!')
        if (full) expect(new TextEncoder().encode(twinkleSplit(f).right).length).toBeLessThanOrEqual(1000)
        for (const l of lines) expect(textWidth(l)).toBeLessThanOrEqual(576)
        // Simulator rejects bigger upgrades; keep every frame ≤1000 UTF-8 bytes.
        expect(new TextEncoder().encode(txt).length, `full=${full} f=${f}`).toBeLessThanOrEqual(1000)
      }
  })
})

function fake() {
  const log: string[] = []
  const bridge = {
    createStartUpPageContainer: async () => (log.push('create'), 0),
    rebuildPageContainer: async () => (log.push('rebuild'), true),
    textContainerUpgrade: async (c: any) => (log.push(`up:${c.containerName}:${c.textColor ?? '-'}`), true),
  }
  return { log, bridge }
}

describe('renderer', () => {
  it('create once, upgrade changed only, rebuild on layout change', async () => {
    const { log, bridge } = fake()
    const r = new Renderer(bridge, new SerialQueue(1000), { crossfadeMs: () => 0 })
    let s = initialState('en')
    await r.show(view(s))
    s = run([{ type: 'HOLD_START' }], s)
    await r.show(view(s))
    expect(log).toEqual(['create', 'up:body:4', 'up:hint:2'])
    s = run([{ type: 'TAP' }, { type: 'TRANSCRIPT_FINAL', text: 'pack', lang: 'en' }], s)
    s = run([{ type: 'PLAN_READY', req: s.req, purpose: 'plan', res: REST }], s)
    await r.show(view(s))
    expect(log.at(-1)).toBe('rebuild')
  })

  it('crossfade celebration → step: fade out, rebuild, fade in', async () => {
    const { log, bridge } = fake()
    const r = new Renderer(bridge, new SerialQueue(1000), { crossfadeMs: () => 10 })
    let s = run([{ type: 'TAP' }], planned())
    expect(s.screen).toBe('celebrate')
    await r.show(view(s))
    while (s.screen === 'celebrate') s = reduce(s, { type: 'TICK', key: 'anim', token: s.timers.anim }).state
    log.length = 0
    await r.show(view(s))
    expect(log).toEqual(['up:fx:2', 'up:fx:1', 'rebuild', 'up:step:1', 'up:step:2', 'up:step:3', 'up:step:4'])
    expect(fadeLevels(4, 1)).toEqual([4, 3, 2, 1])
  })

  it('CROSSFADE_MS 0 → instant cut', async () => {
    const { log, bridge } = fake()
    const r = new Renderer(bridge, new SerialQueue(1000), { crossfadeMs: () => 0 })
    let s = run([{ type: 'TAP' }], planned())
    await r.show(view(s))
    while (s.screen === 'celebrate') s = reduce(s, { type: 'TICK', key: 'anim', token: s.timers.anim }).state
    log.length = 0
    await r.show(view(s))
    expect(log).toEqual(['rebuild'])
  })

  it('08 rolling uses the split layout, then only the halves change per frame', async () => {
    const { log, bridge } = fake()
    const r = new Renderer(bridge, new SerialQueue(1000), { crossfadeMs: () => 0 })
    await r.show(view(initialState('en')))
    const s = { ...planned(), screen: 'rolling' as const, frame: 0 }
    log.length = 0
    await r.show(view(s))
    expect(log).toEqual(['rebuild'])
    log.length = 0
    await r.show(view({ ...s, frame: 1 }))
    expect(log).toEqual(['up:fxL:4', 'up:fxR:4'])
  })

  it('a hung call times out and the queue keeps going', async () => {
    const bridge = {
      createStartUpPageContainer: async () => 0,
      rebuildPageContainer: () => new Promise<boolean>(() => {}),
      textContainerUpgrade: async () => true,
    }
    const r = new Renderer(bridge, new SerialQueue(20), { crossfadeMs: () => 0 })
    await r.show(view(initialState('en')))
    await r.show(view(planned())) // rebuild hangs → timeout, no throw
    expect(r.isStarted).toBe(true)
  })
})
