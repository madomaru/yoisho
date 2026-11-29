import { describe, expect, it } from 'vitest'
import { FRAMES, initialState, reduce } from '../state/reducer'
import type { Action, State } from '../state/types'
import type { FirstResponse, RestResponse } from '../shared/types'
import { ICONS, iconData } from './icons'
import { encodeGray4Png } from './icons/png'
import { LAYOUTS, box, fitsOn, innerWidth, isImage } from './layouts'
import { fitLine, textWidth } from './measure'
import { Renderer, SerialQueue } from './renderer'
import { parseSettings } from './settings'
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
    estSec: 30,
  })),
}
const SIT: FirstResponse = {
  title: 'Pack',
  why: 'w',
  lang: 'en',
  first: { text: 'Sit up', smaller: [], estSec: 10 },
  needsUp: true,
  source: 'mock',
  ms: 1,
}

function run(actions: Action[], s: State = initialState('en')) {
  for (const a of actions) s = reduce(s, a).state
  return s
}
const fire = (s: State, key: string) => reduce(s, { type: 'TICK', key, token: s.timers[key] }).state

function planned(): State {
  const s = run([{ type: 'TEXT_SUBMIT', text: 'pack' }])
  return run([{ type: 'PLAN_READY', req: s.req, purpose: 'plan', res: REST }], s)
}
function sitUpStep(): State {
  const s = run([{ type: 'POSTURE', posture: 'lying' }, { type: 'TEXT_SUBMIT', text: 'pack' }])
  return run([{ type: 'FIRST_READY', req: s.req, res: SIT }], s)
}
/** Celebrating step 1 → the moment the crossfade starts. */
function fadeStart(): State {
  let s = run([{ type: 'TAP' }], planned())
  for (let i = 0; i < FRAMES - 1; i++) s = fire(s, 'anim')
  return fire(s, 'hold')
}

describe('layouts', () => {
  it('SDK limits: ≤12 total, ≤8 text, ≤4 image (≤5 text except the crossfade page), one capture', () => {
    for (const [id, boxes] of Object.entries(LAYOUTS)) {
      const text = boxes.filter(b => !isImage(b))
      const img = boxes.filter(isImage)
      expect(boxes.length, id).toBeLessThanOrEqual(12)
      expect(text.length, id).toBeLessThanOrEqual(id === 'stepFx' ? 6 : 5)
      expect(img.length, id).toBeLessThanOrEqual(4)
      expect(boxes.filter(b => b.capture), id).toHaveLength(1)
      expect(new Set(boxes.map(b => b.id)).size, id).toBe(boxes.length)
      for (const b of boxes) {
        expect(b.x + b.w).toBeLessThanOrEqual(576)
        expect(b.y + b.h).toBeLessThanOrEqual(288)
        expect(b.name.length).toBeLessThanOrEqual(16)
        if (isImage(b)) {
          expect(b.w).toBeGreaterThanOrEqual(20)
          expect(b.w).toBeLessThanOrEqual(288)
          expect(b.h).toBeGreaterThanOrEqual(20)
          expect(b.h).toBeLessThanOrEqual(144)
        }
      }
    }
  })
  it('icons do not overlap text boxes', () => {
    const hit = (a: any, b: any) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
    for (const [id, boxes] of Object.entries(LAYOUTS))
      for (const i of boxes.filter(isImage))
        for (const b of boxes.filter(b => !isImage(b))) expect(hit(i, b), `${id}: icon vs ${b.name}`).toBe(false)
  })
  it('crossfade page is a superset of the step page', () => {
    expect(fitsOn('step', 'stepFx')).toBe(true)
    expect(fitsOn('stepFx', 'step')).toBe(false)
    expect(fitsOn('sitUp', 'step')).toBe(false)
    expect(fitsOn('idle', 'listening')).toBe(false)
  })
})

describe('icons', () => {
  it('every icon matches its image box and the SDK size limits, and encodes as a 4-bit PNG', () => {
    const sizes: Record<string, [number, number]> = {
      micIdle: [48, 48], micListening: [64, 64], hourglass: [64, 64], micX: [64, 64],
      clock: [48, 48], sitUp: [136, 64], digit3: [90, 120], digit2: [90, 120], digit1: [90, 120],
    }
    for (const [name, frames] of Object.entries(ICONS))
      for (const f of frames) {
        expect(f.px.length, name).toBe(f.w * f.h)
        expect([f.w, f.h], name).toEqual(sizes[name])
        expect(f.w).toBeLessThanOrEqual(288)
        expect(f.h).toBeLessThanOrEqual(144)
        expect(Math.max(...f.px), name).toBeGreaterThan(0)
      }
    // canvas opacity → level: idle mic .6 → 9, listening waves .5 → 8 (frame 2 only)
    expect(Math.max(...ICONS.micIdle[0].px)).toBe(9)
    expect(ICONS.micListening[0].px.includes(8)).toBe(false)
    expect(ICONS.micListening[1].px.includes(8)).toBe(true)
    // every image box in a layout has an icon of exactly that size where it is used
    expect(LAYOUTS.sitUp.find(isImage)).toMatchObject({ w: 136, h: 64 })
    expect(LAYOUTS.countdown.find(isImage)).toMatchObject({ w: 90, h: 120 })
    const png = iconData('micIdle')
    expect(png.slice(0, 8)).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    expect(ICONS.sitUp).toHaveLength(2)
  })
  it('PNG structure is valid (IHDR 4-bit grey)', () => {
    const p = encodeGray4Png(3, 2, [0, 15, 7, 1, 2, 3])
    const v = new DataView(p.buffer)
    expect(String.fromCharCode(...p.slice(12, 16))).toBe('IHDR')
    expect(v.getUint32(16)).toBe(3)
    expect(p[24]).toBe(4)
    expect(String.fromCharCode(...p.slice(-8, -4))).toBe('IEND')
  })
})

describe('view', () => {
  it('progress bar', () => {
    expect(progressText(2, 5)).toBe('■■□□□  3/5') // canvas: 2 done, on step 3
    expect(progressText(0, 5)).toBe('□□□□□  1/5')
    expect(progressText(5, 5, 5)).toBe('■■■■■  5/5')
  })
  it('idle shows header + hint + mic icon', () => {
    const v = view(initialState('en'))
    expect(v.layout).toBe('idle')
    expect(v.texts.header.content).toBe('YOISHO')
    expect(Object.keys(v.texts)).toEqual(['header', 'progress', 'hint'])
    expect(v.texts.hint.content).toContain('hold: talk')
    expect(v.images?.icon.icon).toBe('micIdle')
  })
  it('icons per screen (F-20)', () => {
    const l = run([{ type: 'HOLD_START' }])
    expect(view(l).images?.icon.icon).toBe('micListening')
    expect(view(l).texts.body.content.trim()).toBe('') // no "Listening..." text
    expect(view(fire(l, 'icon')).images?.icon.frame).toBe(1)
    expect(view(run([{ type: 'TEXT_SUBMIT', text: 'x' }])).images?.icon.icon).toBe('hourglass')
    expect(view(run([{ type: 'TEXT_SUBMIT', text: ' ' }])).images?.icon.icon).toBe('micX')
    expect(view(planned()).images).toBeUndefined()
    const nudged = fire(planned(), 'nudge')
    expect(view(nudged).layout).toBe('nudge')
    expect(view(nudged).images?.icon.icon).toBe('clock')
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
  it('04 sit up: person icon, then 3-2-1 digits, SIT UP!, Not yet?', () => {
    let s = sitUpStep()
    let v = view(s)
    expect(v.layout).toBe('sitUp')
    expect(v.texts.step.content).toBe('Sit up')
    expect(v.texts.hint.content).toContain('(in 2s)')
    expect(v.texts.sub.content).toContain('It counts by itself.')
    expect(v.images?.icon).toEqual({ icon: 'sitUp', frame: 0 })
    s = fire(s, 'icon')
    expect(view(s).images?.icon.frame).toBe(1)
    s = fire(s, 'cd')
    expect(view(s).layout).toBe('countdown')
    expect(view(s).images?.icon.icon).toBe('digit3')
    expect(view(s).texts.body.content).toBe('get ready')
    s = fire(fire(s, 'cd'), 'cd')
    expect(view(s).images?.icon.icon).toBe('digit1')
    s = fire(s, 'cd')
    expect(view(s).layout).toBe('sitUpGo')
    expect(view(s).texts.body.content).toContain('SIT UP!')
    s = fire(s, 'notYet')
    v = view(s)
    expect(v.layout).toBe('notYet')
    expect(v.texts.body.content).toBe("Not yet? That's OK.")
    expect(v.texts.hint.content).toBe('tap: count again     double-tap: exit')
  })
  it('crossfade scene: step rises while DONE fades (O0)', () => {
    let s = fadeStart()
    const levels: [number, number, string][] = []
    while (s.fadeIn) {
      const v = view(s)
      expect(v.layout).toBe('stepFx')
      levels.push([v.texts.step.color, v.texts.fx.color, v.texts.fx.content.trim() ? 'fx' : 'blank'])
      s = fire(s, 'fade')
    }
    expect(levels).toEqual([
      [1, 3, 'fx'],
      [2, 2, 'fx'],
      [3, 1, 'fx'],
      [4, 0, 'blank'],
    ])
    expect(view(s).layout).toBe('step')
  })
  it('ja UI strings', () => {
    expect(view(initialState('ja')).texts.hint.content).toContain('長押し')
  })
})

describe('settings migration', () => {
  it('nudgeMin 5/10 → auto, 0 → off, default auto', () => {
    expect(parseSettings('{"nudgeMin":5}').nudge).toBe('auto')
    expect(parseSettings('{"nudgeMin":10}').nudge).toBe('auto')
    expect(parseSettings('{"nudgeMin":0}').nudge).toBe('off')
    expect(parseSettings('').nudge).toBe('auto')
    expect(parseSettings('{"nudge":"off"}').nudge).toBe('off')
  })
})

describe('twinkle', () => {
  it('10 rows, label centred, lines fit, ≤1000 bytes', () => {
    for (const full of [false, true])
      for (let f = 0; f < 6; f++) {
        const txt = full ? twinkleSplit(f).left : twinkleFrame(f, 'DONE!', false)
        const lines = txt.split('\n')
        expect(lines).toHaveLength(ROWS)
        if (!full) expect(lines[5]).toContain('DONE!')
        if (full) expect(new TextEncoder().encode(twinkleSplit(f).right).length).toBeLessThanOrEqual(1000)
        for (const l of lines) expect(textWidth(l)).toBeLessThanOrEqual(576)
        expect(new TextEncoder().encode(txt).length, `full=${full} f=${f}`).toBeLessThanOrEqual(1000)
      }
  })
})

function fake(opts: { slow?: number } = {}) {
  const log: string[] = []
  const wait = () => new Promise(r => setTimeout(r, opts.slow ?? 0))
  const bridge = {
    createStartUpPageContainer: async () => (log.push('create'), 0),
    rebuildPageContainer: async () => (await wait(), log.push('rebuild'), true),
    textContainerUpgrade: async (c: any) => (await wait(), log.push(`up:${c.containerName}:${c.textColor ?? '-'}`), true),
    updateImageRawData: async (c: any) => (log.push(`img:${c.containerName}:${c.imageData.length > 100 ? 'png' : '?'}`), 'success'),
  }
  return { log, bridge }
}

describe('renderer', () => {
  it('create once (+ image), upgrade changed only, rebuild on layout change', async () => {
    const { log, bridge } = fake()
    const r = new Renderer(bridge, new SerialQueue(1000))
    let s = initialState('en')
    await r.show(view(s))
    expect(log).toEqual(['create', 'img:icon:png'])
    log.length = 0
    s = run([{ type: 'HOLD_START' }], s)
    await r.show(view(s))
    expect(log).toEqual(['rebuild', 'img:icon:png']) // 01 → 02: new layout + mic 64
    log.length = 0
    s = run([{ type: 'TRANSCRIPT_PARTIAL', text: 'pack' }], s)
    await r.show(view(s))
    expect(log).toEqual(['up:body:4']) // partial: one text upgrade, no image resend
    s = run([{ type: 'TAP' }, { type: 'TRANSCRIPT_FINAL', text: 'pack', lang: 'en' }], s)
    s = run([{ type: 'PLAN_READY', req: s.req, purpose: 'plan', res: REST }], s)
    await r.show(view(s))
    expect(log.at(-1)).toBe('rebuild')
  })

  it('crossfade: one rebuild into the fx page, then upgrades only; end blanks fx without rebuild', async () => {
    const { log, bridge } = fake()
    const r = new Renderer(bridge, new SerialQueue(1000))
    let s = run([{ type: 'TAP' }], planned())
    await r.show(view(s)) // celebrate
    for (let i = 0; i < FRAMES - 1; i++) s = fire(s, 'anim')
    s = fire(s, 'hold')
    log.length = 0
    await r.show(view(s))
    expect(log).toEqual(['rebuild'])
    log.length = 0
    while (s.fadeIn) {
      s = fire(s, 'fade')
      await r.show(view(s))
    }
    expect(log).not.toContain('rebuild')
    expect(log.at(-1)).toBe('up:fx:-') // fx blanked at the end
    expect(log).toContain('up:step:4')
  })

  it('a newer scene wins over an in-flight fade (no stale overwrite)', async () => {
    const { log, bridge } = fake({ slow: 5 })
    const r = new Renderer(bridge, new SerialQueue(1000))
    let s = fadeStart()
    await r.show(view(s))
    log.length = 0
    const mid = fire(s, 'fade')
    const p1 = r.show(view(mid))
    s = run([{ type: 'TAP' }], mid) // tap mid-fade → celebrate
    const p2 = r.show(view(s))
    await Promise.all([p1, p2])
    expect(log.at(-1)).toBe('rebuild') // ended on the twinkle page
    // and nothing from the fade came after it
    const after = log.slice(log.lastIndexOf('rebuild') + 1)
    expect(after).toEqual([])
  })

  it('08 rolling uses the split layout, then only the halves change per frame', async () => {
    const { log, bridge } = fake()
    const r = new Renderer(bridge, new SerialQueue(1000))
    await r.show(view(initialState('en')))
    const s = { ...planned(), screen: 'rolling' as const, frame: 0 }
    log.length = 0
    await r.show(view(s))
    expect(log).toEqual(['rebuild'])
    log.length = 0
    await r.show(view({ ...s, frame: 1 }))
    expect(log).toEqual(['up:fxL:4', 'up:fxR:4'])
  })

  it('sit-up icon animation sends only the image', async () => {
    const { log, bridge } = fake()
    const r = new Renderer(bridge, new SerialQueue(1000))
    let s = sitUpStep()
    await r.show(view(s))
    log.length = 0
    s = fire(s, 'icon')
    await r.show(view(s))
    expect(log).toEqual(['img:icon:png'])
  })

  it('a failed call is retried ~500 ms later without a new scene', async () => {
    let fail = true
    const log: string[] = []
    const bridge = {
      createStartUpPageContainer: async () => 0,
      rebuildPageContainer: async () => {
        log.push('rebuild')
        if (fail) {
          fail = false
          return false
        }
        return true
      },
      textContainerUpgrade: async () => true,
      updateImageRawData: async () => 'success',
    }
    const r = new Renderer(bridge, new SerialQueue(1000))
    await r.show(view(initialState('en')))
    await r.show(view(planned())) // rebuild fails
    expect(log).toEqual(['rebuild'])
    await new Promise(res => setTimeout(res, 650))
    expect(log).toEqual(['rebuild', 'rebuild'])
  })

  it('a hung call times out and the queue keeps going', async () => {
    const bridge = {
      createStartUpPageContainer: async () => 0,
      rebuildPageContainer: () => new Promise<boolean>(() => {}),
      textContainerUpgrade: async () => true,
      updateImageRawData: async () => 'success',
    }
    const r = new Renderer(bridge, new SerialQueue(20))
    await r.show(view(initialState('en')))
    await r.show(view(planned())) // rebuild hangs → timeout, no throw
    expect(r.isStarted).toBe(true)
  })
})
