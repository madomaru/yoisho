import { describe, expect, it } from 'vitest'
import { fallbackRest, fallbackSteps } from './fallback'
import { fetchFirst, fetchRest } from './steps'

const req = { part: 'rest' as const, task: 'pack for my trip', posture: 'upright' as const, lang: 'auto' as const }

describe('fallback', () => {
  it('5 steps per posture and language', () => {
    for (const p of ['lying', 'upright', 'unknown'] as const)
      for (const l of ['en', 'ja'] as const) expect(fallbackSteps(p, l)).toHaveLength(5)
    expect(fallbackSteps('lying', 'en')[0].text).toBe('Sit up')
    expect(fallbackSteps('lying', 'ja')[0].text).toBe('起き上がる')
  })
  it('one more after 5 done → 1 step', () => {
    const r = fallbackRest({ ...req, doneSteps: ['a', 'b', 'c', 'd', 'e'] })
    expect(r.steps).toHaveLength(1)
    expect(r.source).toBe('fallback')
  })
  it('detects Japanese', () => {
    expect(fallbackRest({ ...req, task: '荷造りする' }).lang).toBe('ja')
  })
})

describe('steps client', () => {
  it('returns fallback when the server is down', async () => {
    const f = (() => Promise.reject(new Error('ECONNREFUSED'))) as unknown as typeof fetch
    expect((await fetchRest(req, f)).source).toBe('fallback')
    expect((await fetchFirst({ ...req, part: 'first' }, f)).source).toBe('fallback')
  })
  it('times out', async () => {
    const f = ((_u: string, init: RequestInit) =>
      new Promise((_, rej) => init.signal!.addEventListener('abort', () => rej(new Error('abort'))))) as unknown as typeof fetch
    expect((await fetchRest(req, f, 20)).source).toBe('fallback')
  })
  it('passes good responses through', async () => {
    const body = { title: 'T', why: 'w', lang: 'en', source: 'ai', ms: 3, steps: [{ text: ' Stand up ', smaller: ['a'] }] }
    const f = (() => Promise.resolve(new Response(JSON.stringify(body)))) as unknown as typeof fetch
    const r = await fetchRest(req, f)
    expect(r.source).toBe('ai')
    expect(r.steps[0].text).toBe('Stand up')
  })
})
