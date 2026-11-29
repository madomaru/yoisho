import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { createApp } from '../src/app.ts'
import { resetBudget } from '../src/budget.ts'
import { config, findEnvFile, parseEnv } from '../src/env.ts'
import { fixedSteps, mockPlan } from '../src/fallback.ts'
import { clip, CLIP_LIMITS, detectLang } from '../src/limits.ts'
import { normalizeSteps, parseRequest } from '../src/steps.ts'
import { cleanTranscript, mockTranscript } from '../src/transcribe.ts'
import { createRateLimiter, MAX_AUDIO_BYTES, MAX_JSON_BYTES } from '../src/guard.ts'
import type { Lang, Step } from '../src/types.ts'

const app = createApp()
const realFetch = globalThis.fetch
const saved = { ...config }

function post(path: string, body: unknown, ct = 'application/json') {
  return app.request(path, {
    method: 'POST',
    headers: { 'Content-Type': ct },
    body: ct === 'application/json' ? JSON.stringify(body) : (body as BodyInit),
  })
}

function assertStep(s: Step, lang: Lang) {
  assert.equal(typeof s.text, 'string')
  assert.ok(s.text.length > 0)
  assert.ok([...s.text].length <= CLIP_LIMITS[lang].text, `too long: ${s.text}`)
  assert.ok(Array.isArray(s.smaller))
  assert.ok(s.smaller.length === 0 || (s.smaller.length >= 2 && s.smaller.length <= 3))
  for (const x of s.smaller) assert.ok([...x].length <= CLIP_LIMITS[lang].text, `too long: ${x}`)
}

beforeEach(() => {
  Object.assign(config, saved, { apiKey: '' })
  resetBudget()
})
afterEach(() => {
  globalThis.fetch = realFetch
})

describe('env', () => {
  test('walk-up finds .env in an ancestor', () => {
    const root = mkdtempSync(join(tmpdir(), 'yoisho-env-'))
    const deep = join(root, 'a', 'b', 'server')
    mkdirSync(deep, { recursive: true })
    writeFileSync(join(root, '.env'), 'X=1\n')
    assert.equal(findEnvFile(deep), join(root, '.env'))
  })
  test('returns null when none', () => {
    const root = mkdtempSync(join(tmpdir(), 'yoisho-noenv-'))
    assert.equal(findEnvFile(root, '.env.does-not-exist-xyz'), null)
  })
  test('parses quotes and comments', () => {
    const v = parseEnv('# c\nA=1\nB="two words"\nexport C=\'x\'\nD=val # note\nE=')
    assert.deepEqual(v, { A: '1', B: 'two words', C: 'x', D: 'val', E: '' })
  })
})

describe('mock mode endpoints', () => {
  test('health', async () => {
    const r = await app.request('/api/health')
    assert.equal(((await r.json()) as { mode: string }).mode, 'mock')
  })

  test('transcribe partials grow with seq, final is full', async () => {
    const wav = new Uint8Array(1000)
    const a = (await (await post('/api/transcribe?final=0&lang=auto&seq=0', wav, 'audio/wav')).json()) as Record<string, unknown>
    const b = (await (await post('/api/transcribe?final=0&lang=auto&seq=2', wav, 'audio/wav')).json()) as Record<string, unknown>
    const f = (await (await post('/api/transcribe?final=1&lang=en&seq=5', wav, 'audio/wav')).json()) as Record<string, unknown>
    for (const x of [a, b, f]) {
      assert.deepEqual(Object.keys(x).sort(), ['final', 'lang', 'ms', 'seq', 'text'])
      assert.equal(typeof x.ms, 'number')
    }
    assert.ok((a.text as string).length < (b.text as string).length)
    assert.equal(f.text, 'I need to pack for my business trip tomorrow')
    assert.equal(f.final, true)
    assert.equal(f.seq, 5)
    const j = (await (await post('/api/transcribe?final=1&lang=ja&seq=1', wav, 'audio/wav')).json()) as Record<string, unknown>
    assert.equal(j.lang, 'ja')
  })

  test('steps first', async () => {
    const r = await post('/api/steps', { part: 'first', task: 'I need to pack for my trip', posture: 'upright', lang: 'auto' })
    assert.equal(r.status, 200)
    const j = (await r.json()) as Record<string, any>
    assert.equal(j.source, 'mock')
    assert.equal(j.lang, 'en')
    assert.ok(j.title && j.why)
    assertStep(j.first, 'en')
    assert.doesNotMatch(j.first.text, /sit up/i)
  })

  test('steps rest lying with firstFixed', async () => {
    const r = await post('/api/steps', { part: 'rest', task: '明日の出張の荷造り', posture: 'lying', lang: 'auto', firstFixed: '起き上がる' })
    const j = (await r.json()) as Record<string, any>
    assert.equal(j.lang, 'ja')
    assert.equal(j.steps.length, 5)
    assert.equal(j.steps[0].text, '起き上がる')
    j.steps.forEach((s: Step) => assertStep(s, 'ja'))
    assert.ok([...j.title].length <= CLIP_LIMITS.ja.title)
  })

  test('steps rest with doneSteps returns remaining count (min 1)', async () => {
    const all = ['Sit up', 'Stand up', 'Walk to the closet', 'Pull out your suitcase', 'Open it on the floor']
    const j2 = (await (await post('/api/steps', { part: 'rest', task: 'pack', posture: 'lying', lang: 'en', firstFixed: 'Sit up', doneSteps: all.slice(0, 2) })).json()) as any
    assert.equal(j2.steps.length, 3)
    const j5 = (await (await post('/api/steps', { part: 'rest', task: 'pack', posture: 'upright', lang: 'en', doneSteps: all })).json()) as any
    assert.equal(j5.steps.length, 1)
  })

  test('bad request → 400 {error}', async () => {
    const r = await post('/api/steps', { part: 'x', task: '' })
    assert.equal(r.status, 400)
    assert.ok(((await r.json()) as { error: string }).error)
  })
})

describe('fallback on timeout', () => {
  function hangingFetch() {
    globalThis.fetch = ((_u: unknown, init?: RequestInit) =>
      new Promise((_res, rej) => {
        init?.signal?.addEventListener('abort', () => rej(init.signal!.reason))
      })) as typeof fetch
  }

  test('first times out → fallback quickly', async () => {
    Object.assign(config, { apiKey: 'test-key', firstTimeoutMs: 150 })
    hangingFetch()
    const t0 = Date.now()
    const j = (await (await post('/api/steps', { part: 'first', task: 'wash the dishes', posture: 'upright', lang: 'en' })).json()) as any
    assert.equal(j.source, 'fallback')
    assertStep(j.first, 'en')
    assert.ok(Date.now() - t0 < 1500)
  })

  test('rest times out → fixed 5 steps per posture', async () => {
    Object.assign(config, { apiKey: 'test-key', restTimeoutMs: 150 })
    hangingFetch()
    const j = (await (await post('/api/steps', { part: 'rest', task: 'wash the dishes', posture: 'lying', lang: 'en', firstFixed: 'Sit up' })).json()) as any
    assert.equal(j.source, 'fallback')
    assert.equal(j.steps.length, 5)
    assert.equal(j.steps[0].text, 'Sit up')
  })

  test('HTTP error → fallback', async () => {
    Object.assign(config, { apiKey: 'test-key' })
    globalThis.fetch = (async () => new Response('nope', { status: 500 })) as typeof fetch
    const j = (await (await post('/api/steps', { part: 'rest', task: '皿洗い', posture: 'upright', lang: 'auto' })).json()) as any
    assert.equal(j.source, 'fallback')
    assert.equal(j.lang, 'ja')
    assert.equal(j.steps.length, 5)
  })

  test('valid AI JSON is repaired and returned as ai', async () => {
    Object.assign(config, { apiKey: 'test-key' })
    const content = JSON.stringify({
      title: 'Wash the dishes tonight before bed please',
      why: 'why: A clean kitchen makes tomorrow morning feel so much lighter',
      steps: [
        { text: 'Sit up on the couch', smaller: ['a', 'b'] },
        { text: 'Stand up.', smaller: ['Lean forward', 'Push up'] },
        { text: 'Walk to the kitchen sink and look at all the dishes there', smaller: [] },
        { text: 'Turn on the tap', smaller: ['Reach for it', 'Turn it', 'Feel the water', 'extra'] },
        { text: 'Stand up', smaller: [] },
      ],
    })
    globalThis.fetch = (async () =>
      Response.json({ choices: [{ message: { content } }], usage: { prompt_tokens: 10, completion_tokens: 10, cost: 0.001 } })) as typeof fetch
    const j = (await (await post('/api/steps', { part: 'rest', task: 'wash the dishes', posture: 'upright', lang: 'en' })).json()) as any
    assert.equal(j.source, 'ai')
    assert.equal(j.steps.length, 5)
    j.steps.forEach((s: Step) => assertStep(s, 'en'))
    assert.ok(!j.steps.some((s: Step) => /sit up/i.test(s.text)), 'upright must not contain sit up')
    assert.equal(j.steps[0].text, 'Stand up')
    assert.ok([...j.title].length <= 24 && [...j.why].length <= 34)
    assert.doesNotMatch(j.why, /^why/i)
  })
})

describe('validation helpers', () => {
  test('clip cuts at word boundary', () => {
    const c = clip('Walk to the kitchen sink and look at the dishes', 30, 'en')
    assert.ok(c.length <= 30)
    assert.ok(!c.endsWith(' '))
    const j = clip('立ち上がって台所まで歩いて行ってお皿を見る', 16, 'ja')
    assert.equal([...j].length, 16)
    assert.ok(j.endsWith('…'), 'a Japanese cut is marked')
  })
  test('Japanese why a few characters over the target is kept whole', () => {
    // eval-ja 2026-11-29: 「シンクがすっきりして気持ちが軽くなる」 (18) was cut at 17.
    const why = 'シンクがすっきりして気持ちが軽くなる'
    assert.equal(clip(why, CLIP_LIMITS.ja.why, 'ja'), why)
    assert.equal(clip('洗い物を流しに全部まとめて置いておく', CLIP_LIMITS.ja.text, 'ja'), '洗い物を流しに全部まとめて置いておく')
  })
  test('normalizeSteps pads and enforces count', () => {
    const s = normalizeSteps([{ text: 'Stand up', smaller: [] }], { count: 5, lang: 'en', posture: 'upright' })
    assert.equal(s.length, 5)
    const t = normalizeSteps('garbage', { count: 4, lang: 'en', posture: 'lying', firstFixed: 'Sit up' })
    assert.equal(t.length, 4)
    assert.equal(t[0].text, 'Sit up')
    assert.equal(t.filter((x) => x.text === 'Sit up').length, 1)
  })
  test('fixed and mock steps fit limits', () => {
    for (const lang of ['en', 'ja'] as Lang[])
      for (const p of ['lying', 'upright', 'unknown'] as const) {
        fixedSteps(p, lang).forEach((s) => assertStep(s, lang))
        mockPlan('pack for trip 出張', p, lang).steps.forEach((s) => assertStep(s, lang))
      }
  })
  test('detectLang / parseRequest', () => {
    assert.equal(detectLang('皿を洗う'), 'ja')
    assert.equal(detectLang('wash dishes'), 'en')
    assert.equal(parseRequest({ part: 'rest', task: 'x', posture: 'weird', lang: 'auto' }).posture, 'unknown')
  })
  test('transcript helpers', () => {
    assert.equal(cleanTranscript(' Thank you. '), '')
    assert.equal(cleanTranscript('I need to pack'), 'I need to pack')
    assert.ok(mockTranscript('ja', 0, false).length < mockTranscript('ja', 3, false).length)
  })
})

describe('abuse guards', () => {
  const post = (a: ReturnType<typeof createApp>, path: string, body: BodyInit, type: string) =>
    a.request(path, { method: 'POST', headers: { 'content-type': type }, body })

  test('too much audio is refused before any paid call', async () => {
    const r = await post(createApp(), '/api/transcribe?final=1', new Uint8Array(MAX_AUDIO_BYTES + 1), 'audio/wav')
    assert.equal(r.status, 413)
  })
  test('a huge steps body is refused', async () => {
    const body = JSON.stringify({ part: 'first', task: 'x'.repeat(MAX_JSON_BYTES) })
    assert.equal((await post(createApp(), '/api/steps', body, 'application/json')).status, 413)
  })
  test('rate limit answers 429 after the per-minute cap', async () => {
    const a = createApp({ steps: 2, transcribe: 2 })
    const body = JSON.stringify({ part: 'first', task: 'Wash the dishes', posture: 'upright', lang: 'en' })
    assert.equal((await post(a, '/api/steps', body, 'application/json')).status, 200)
    assert.equal((await post(a, '/api/steps', body, 'application/json')).status, 200)
    const r = await post(a, '/api/steps', body, 'application/json')
    assert.equal(r.status, 429)
    assert.deepEqual(await r.json(), { error: 'too many requests' })
  })
  test('sliding window frees up after a minute', () => {
    const l = createRateLimiter(1, 60_000)
    assert.ok(l.take(0))
    assert.ok(!l.take(59_999))
    assert.ok(l.take(60_000))
  })
  test('firstFixed and doneSteps are length-capped', () => {
    const r = parseRequest({ part: 'rest', task: 't', firstFixed: 'a'.repeat(5000), doneSteps: ['b'.repeat(5000)] })
    assert.equal(r.firstFixed!.length, 60)
    assert.equal(r.doneSteps![0].length, 100)
  })
})
