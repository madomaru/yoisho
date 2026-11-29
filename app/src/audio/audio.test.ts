import { describe, expect, it } from 'vitest'
import { createTranscriber } from './transcriber'
import { encodeWav, rms } from './wav'

describe('wav', () => {
  it('writes a 44-byte RIFF header', () => {
    const pcm = new Uint8Array([1, 0, 2, 0, 3])
    const w = encodeWav(pcm)
    const v = new DataView(w.buffer)
    expect(String.fromCharCode(...w.slice(0, 4))).toBe('RIFF')
    expect(String.fromCharCode(...w.slice(8, 12))).toBe('WAVE')
    expect(v.getUint32(24, true)).toBe(16000)
    expect(v.getUint16(34, true)).toBe(16)
    expect(v.getUint32(40, true)).toBe(4) // odd byte dropped
    expect(w.length).toBe(48)
  })
  it('rms', () => {
    const p = new Uint8Array(4)
    new DataView(p.buffer).setInt16(0, 16384, true)
    new DataView(p.buffer).setInt16(2, -16384, true)
    expect(rms(p)).toBeCloseTo(0.5)
  })
})

function deferred<T>() {
  let resolve!: (v: T) => void
  const p = new Promise<T>(r => (resolve = r))
  return { p, resolve }
}

const flush = () => new Promise(r => setTimeout(r, 0))

describe('transcriber', () => {
  it('posts partials, drops stale seq, finishes with final=1', async () => {
    const calls: { url: string; d: ReturnType<typeof deferred<Response>> }[] = []
    const f = ((url: string) => {
      const d = deferred<Response>()
      calls.push({ url, d })
      return d.p
    }) as unknown as typeof fetch
    let tick: () => void = () => {}
    const partials: string[] = []
    const t = createTranscriber({
      fetch: f,
      lang: () => 'en',
      onPartial: x => partials.push(x),
      setInterval: fn => ((tick = fn), 1),
      clearInterval: () => {},
    })
    t.start()
    t.push(new Uint8Array(3200))
    tick()
    expect(calls[0].url).toContain('final=0&seq=1&lang=en')
    tick() // in flight → skipped
    expect(calls).toHaveLength(1)
    const ok = (body: object) => new Response(JSON.stringify(body), { status: 200 })
    calls[0].d.resolve(ok({ text: 'pack', seq: 1, final: false, lang: 'en', ms: 1 }))
    await flush()
    expect(partials).toEqual(['pack'])
    t.push(new Uint8Array(3200))
    tick()
    expect(calls[1].url).toContain('seq=2')
    const fin = t.finish()
    expect(calls[2].url).toContain('final=1&seq=3')
    calls[1].d.resolve(ok({ text: 'pack for', seq: 2, final: false, lang: 'en', ms: 1 }))
    calls[2].d.resolve(ok({ text: 'pack for my trip', seq: 3, final: true, lang: 'en', ms: 1 }))
    expect((await fin)?.text).toBe('pack for my trip')
    await flush()
    expect(partials).toEqual(['pack']) // seq 2 arrived after final → dropped
  })

  it('finish without audio → empty text; network error → null', async () => {
    const f = (() => Promise.reject(new Error('down'))) as unknown as typeof fetch
    const t = createTranscriber({ fetch: f, lang: () => 'auto', onPartial: () => {}, setInterval: () => 1, clearInterval: () => {} })
    t.start()
    expect((await t.finish())?.text).toBe('')
    t.start()
    t.push(new Uint8Array(10))
    expect(await t.finish()).toBeNull()
  })
})
