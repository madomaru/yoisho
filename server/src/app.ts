import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { BudgetExceeded, spent } from './budget.ts'
import { config } from './env.ts'
import { BadRequest, generateFirst, generateRest, parseRequest } from './steps.ts'
import { handleTranscribe } from './transcribe.ts'
import { createRateLimiter, LIMITS_PER_MIN, MAX_AUDIO_BYTES, MAX_JSON_BYTES } from './guard.ts'

export function createApp(limits = LIMITS_PER_MIN) {
  const app = new Hono()
  const rate = { steps: createRateLimiter(limits.steps), transcribe: createRateLimiter(limits.transcribe) }
  // No CORS: the app reaches us through the Vite proxy (same origin), and we only listen on 127.0.0.1.

  app.get('/api/health', (c) =>
    c.json({ ok: true, mode: config.apiKey ? 'live' : 'mock', spentUsd: Number(spent().toFixed(4)) }),
  )

  app.post(
    '/api/transcribe',
    bodyLimit({ maxSize: MAX_AUDIO_BYTES, onError: (c) => c.json({ error: 'audio too large' }, 413) }),
    async (c) => {
      if (!rate.transcribe.take()) return c.json({ error: 'too many requests' }, 429)
      const final = c.req.query('final') === '1'
      const langQ = c.req.query('lang')
      const lang = langQ === 'en' || langQ === 'ja' ? langQ : 'auto'
      const seq = Number(c.req.query('seq') ?? 0) || 0
      const buf = Buffer.from(await c.req.arrayBuffer())
      try {
        const r = await handleTranscribe(buf, { final, lang, seq })
        console.log(
          `[transcribe] seq=${seq} final=${final ? 1 : 0} bytes=${buf.length} ${r.ms}ms chars=${r.text.length}`,
        )
        return c.json(r)
      } catch (e) {
        const status = e instanceof BudgetExceeded ? 503 : 502
        console.warn(`[transcribe] error: ${(e as Error).message}`)
        return c.json({ error: status === 503 ? 'budget exceeded' : 'transcription failed' }, status)
      }
      // buf goes out of scope here; audio is never stored (N-06).
    },
  )

  app.post(
    '/api/steps',
    bodyLimit({ maxSize: MAX_JSON_BYTES, onError: (c) => c.json({ error: 'body too large' }, 413) }),
    async (c) => {
      if (!rate.steps.take()) return c.json({ error: 'too many requests' }, 429)
      let req
      try {
        req = parseRequest(await c.req.json().catch(() => null))
      } catch (e) {
        if (e instanceof BadRequest) return c.json({ error: e.message }, 400)
        throw e
      }
      const r = req.part === 'first' ? await generateFirst(req) : await generateRest(req)
      console.log(`[steps] part=${req.part} posture=${req.posture} lang=${r.lang} source=${r.source} ${r.ms}ms`)
      return c.json(r)
    },
  )

  app.notFound((c) => c.json({ error: 'not found' }, 404))
  app.onError((e, c) => {
    console.error('[error]', e)
    return c.json({ error: 'internal error' }, 500)
  })
  return app
}
