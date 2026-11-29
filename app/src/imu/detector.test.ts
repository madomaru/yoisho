import { describe, expect, it } from 'vitest'
import type { ImuSample, PostureEvent } from '../shared/types'
import { createSitUpDetector, detectMode, shouldIgnoreTap } from './detector'
import { parseLog, replay } from './replay'
import { briefSitUp, generate, lyingWithPhone, sitUpAndHold, twoCycles } from './fixtures/synthetic'

const RATES = [5, 10, 20]
const SIT_UP_DONE_MS = 21500 // sitUpAndHold: rise ends at 21.5 s

function postures(events: PostureEvent[]) {
  return events.flatMap(e => (e.type === 'posture' ? [e.posture] : []))
}

describe('sit-up detection', () => {
  it.each(RATES)('fires exactly once after ~2.5 s upright (%d Hz)', hz => {
    const { satUps, events, mode } = replay(sitUpAndHold({ hz }))
    expect(mode).toBe('gravity')
    expect(satUps).toHaveLength(1)
    expect(satUps[0].heldMs).toBeGreaterThanOrEqual(2500)
    expect(satUps[0].heldMs).toBeLessThan(2500 + 1000 / hz + 1)
    // reached within ~3.5 s after the rise ends
    expect(satUps[0].t).toBeLessThan(SIT_UP_DONE_MS + 3500)
    expect(postures(events)).toEqual(['lying', 'upright'])
  })

  it('works with any gravity unit (g, m/s^2, raw counts)', () => {
    for (const scale of [1, 9.8, 16384]) expect(replay(sitUpAndHold({ scale })).satUps).toHaveLength(1)
  })

  it.each(RATES)('does not fire on a brief sit-up (%d Hz)', hz => {
    const { satUps, events } = replay(briefSitUp({ hz }))
    expect(satUps).toHaveLength(0)
    expect(postures(events).at(-1)).toBe('lying')
  })

  it('fires once per lying -> upright transition, not again while leaning back', () => {
    expect(replay(twoCycles()).satUps).toHaveLength(2)
  })

  it.each(RATES)('zero false satUp over 10 min lying with a phone (%d Hz)', hz => {
    for (const seed of [1, 2, 3]) {
      const log = lyingWithPhone({ hz, seed })
      expect(log.at(-1)!.t).toBeGreaterThanOrEqual(600000)
      const { satUps, events } = replay(log)
      expect(satUps).toHaveLength(0)
      expect(postures(events)).toEqual(['lying'])
    }
  })

  it('survives a noisy sensor with spikes and dropped samples', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const o = { seed, noise: 0.2, spikeProb: 0.02, dropProb: 0.1 }
      expect(replay(sitUpAndHold(o)).satUps).toHaveLength(1)
      expect(replay(briefSitUp(o)).satUps).toHaveLength(0)
      expect(replay(lyingWithPhone(o, 3)).satUps).toHaveLength(0)
    }
  })

  it('does not fire when the app starts upright', () => {
    const log = generate([{ ms: 30000, tilt: 10, wobbleDeg: 8 }])
    const { satUps, events } = replay(log)
    expect(satUps).toHaveLength(0)
    expect(postures(events)).toEqual(['upright'])
  })
})

describe('angles mode', () => {
  it('auto-detects Euler angles and detects the sit-up', () => {
    const { satUps, mode } = replay(sitUpAndHold({ mode: 'angles' }))
    expect(mode).toBe('angles')
    expect(satUps).toHaveLength(1)
  })
  it('no false satUp on brief sit-up / phone use', () => {
    expect(replay(briefSitUp({ mode: 'angles' })).satUps).toHaveLength(0)
    expect(replay(lyingWithPhone({ mode: 'angles' }, 3)).satUps).toHaveLength(0)
  })
  it('detectMode heuristic', () => {
    const s = (x: number, y: number, z: number): ImuSample => ({ t: 0, x, y, z })
    expect(detectMode([s(0, 1, 0)])).toBe('gravity')
    expect(detectMode([s(0, 9.7, 0.5)])).toBe('gravity')
    expect(detectMode([s(100, 16000, 300)])).toBe('gravity')
    expect(detectMode([s(80, 3, 120)])).toBe('angles')
  })
})

describe('auto-calibrated axis', () => {
  it('detects a sit-up without knowing the axis (sensor rotated)', () => {
    // swap axes: upright gravity is now along -z
    const log = sitUpAndHold().map(s => ({ t: s.t, x: s.x, y: -s.z, z: -s.y }))
    expect(replay(log).satUps).toHaveLength(0) // wrong fixed axis: never upright
    expect(replay(log, { uprightAxis: '-z' }).satUps).toHaveLength(1)
    expect(replay(log, { uprightAxis: 'auto' }).satUps).toHaveLength(1)
  })
  it('learns the upright direction after the first sit-up', () => {
    expect(replay(twoCycles(), { uprightAxis: 'auto' }).satUps).toHaveLength(2)
  })
})

describe('posture events and gaps', () => {
  it('emits posture events only on change', () => {
    const { events } = replay(twoCycles())
    const p = postures(events)
    for (let i = 1; i < p.length; i++) expect(p[i]).not.toBe(p[i - 1])
    expect(p).toEqual(['lying', 'upright', 'lying', 'upright'])
  })

  it('goes unknown after > 3 s without samples, and recovers', () => {
    const d = createSitUpDetector({ mode: 'gravity' })
    const lying = generate([{ ms: 5000, tilt: 85 }])
    for (const s of lying) d.push(s)
    expect(d.posture()).toBe('lying')
    const last = lying.at(-1)!.t
    expect(d.posture(last + 2900)).toBe('lying')
    expect(d.posture(last + 3100)).toBe('unknown')
    expect(d.tick(last + 2000)).toEqual([])
    expect(d.tick(last + 3100)).toEqual([{ type: 'posture', posture: 'unknown', t: last + 3100 }])
    expect(d.tick(last + 4000)).toEqual([])
    // a gap detected by the next sample also reports unknown first
    const d2 = createSitUpDetector({ mode: 'gravity' })
    for (const s of lying) d2.push(s)
    const ev = d2.push({ ...lying[0], t: last + 5000 })
    expect(ev).toEqual([{ type: 'posture', posture: 'unknown', t: last + 5000 }])
    // stream resumes while upright: posture recovers, and the earlier lying still arms satUp
    const resumed = generate([{ ms: 5000, tilt: 10 }], { t0: last + 5100 })
    const later = resumed.flatMap(s => d2.push(s))
    expect(postures(later)).toEqual(['upright'])
    expect(later.filter(e => e.type === 'satUp')).toHaveLength(1)
  })

  it('reset() forgets everything', () => {
    const d = createSitUpDetector()
    for (const s of sitUpAndHold()) d.push(s)
    expect(d.posture()).toBe('upright')
    d.reset()
    expect(d.posture()).toBe('unknown')
    expect(d.mode()).toBeNull()
  })

  it('ignores all-zero samples', () => {
    const d = createSitUpDetector({ mode: 'gravity' })
    expect(d.push({ t: 0, x: 0, y: 0, z: 0 })).toEqual([])
    expect(d.posture()).toBe('unknown')
  })
})

describe('shouldIgnoreTap (F-12)', () => {
  it.each([
    ['lying', true, true],
    ['upright', true, false],
    ['unknown', true, false],
    ['lying', false, false],
    ['upright', false, false],
    ['unknown', false, false],
  ] as const)('posture=%s autoDetectOn=%s -> %s', (posture, on, expected) => {
    expect(shouldIgnoreTap(posture, on)).toBe(expected)
  })
})

describe('parseLog', () => {
  it('reads probe JSONL and recorder JSON, treating missing axes as 0', () => {
    const jsonl = [
      '{"kind":"load","t":1}',
      '{"kind":"imu","t":10,"x":0.1,"z":0.9,"mark":"lying"}',
      '{"kind":"imu","t":20,"x":0.2,"y":0.3,"z":0.8,"mark":"sitting"}',
    ].join('\n')
    expect(parseLog(jsonl)).toEqual([
      { t: 10, x: 0.1, y: 0, z: 0.9, mark: 'lying' },
      { t: 20, x: 0.2, y: 0.3, z: 0.8, mark: 'sitting' },
    ])
    expect(parseLog('[{"t":1,"x":1,"y":2,"z":3}]')).toEqual([{ t: 1, x: 1, y: 2, z: 3 }])
  })
})

// Real device logs: copy probe/logs/<session>.jsonl (or a recorder .json) into src/imu/fixtures/real/.
const realLogs = import.meta.glob('./fixtures/real/*.{json,jsonl}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const LYING_MARKS = new Set(['lying', 'lying-phone'])

describe.skipIf(Object.keys(realLogs).length === 0)('real device logs', () => {
  it.each(Object.entries(realLogs))('%s: no satUp while marked lying, one per marked sit-up', (_name, text) => {
    const samples = parseLog(text)
    const { satUps } = replay(samples)
    const markAt = (t: number) => samples.reduce((m, s) => (s.t <= t ? (s.mark ?? m) : m), 'none')
    for (const e of satUps) expect(LYING_MARKS.has(markAt(e.t))).toBe(false)
    let sitUps = 0
    let prev = 'none'
    for (const s of samples) {
      const m = s.mark ?? 'none'
      if (m !== prev && (m === 'sitting' || m === 'standing') && (prev === 'lying' || prev === 'rising')) sitUps++
      prev = m
    }
    if (sitUps > 0) expect(satUps.length).toBe(sitUps)
  })
})
