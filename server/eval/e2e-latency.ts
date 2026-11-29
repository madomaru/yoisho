// Requirements §12: time from "finished speaking" (tap = final transcription) to the first step.
// Same path as the app (upright): POST /api/transcribe?final=1, then /api/steps first and rest in parallel;
// the clock stops when `first` arrives. In-process Hono app, live key, ~$0.15 for 1 warm-up + 10 runs.
// Usage: npx tsx eval/e2e-latency.ts [audio.wav] [runs]
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createApp } from '../src/app.ts'
import { spent } from '../src/budget.ts'
import { config } from '../src/env.ts'

if (!config.apiKey) throw new Error('needs the live key (.env); mock mode would not measure anything')
const wav = readFileSync(process.argv[2] ?? join(import.meta.dirname, 'audio/pack-en.wav'))
const runs = Number(process.argv[3] ?? 10)
const app = createApp()
const post = (path: string, body: BodyInit, type: string) =>
  app.request(path, { method: 'POST', headers: { 'content-type': type }, body })

async function once(seq: number) {
  const t0 = performance.now()
  const tr = await (await post(`/api/transcribe?final=1&lang=auto&seq=${seq}`, wav, 'audio/wav')).json()
  const t1 = performance.now()
  const body = (part: string) => JSON.stringify({ part, task: tr.text, posture: 'upright', lang: tr.lang ?? 'auto' })
  const rest = post('/api/steps', body('rest'), 'application/json').then((r) => r.json())
  const first = await (await post('/api/steps', body('first'), 'application/json')).json()
  const t2 = performance.now()
  await rest
  return { total: t2 - t1 + (t1 - t0), stt: t1 - t0, first: t2 - t1, text: tr.text as string, step: first.first?.text, source: first.source }
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

const w = await once(0)
console.log(`warm-up (not counted): ${Math.round(w.total)}ms (stt ${Math.round(w.stt)} + first ${Math.round(w.first)}) "${w.text}"`)
const rows = []
for (let i = 1; i <= runs; i++) {
  const r = await once(i)
  rows.push(r)
  console.log(`#${i}: ${Math.round(r.total)}ms (stt ${Math.round(r.stt)} + first ${Math.round(r.first)}) source=${r.source} "${r.step}"`)
}
const f = (xs: number[]) => `median ${Math.round(median(xs))} / min ${Math.round(Math.min(...xs))} / max ${Math.round(Math.max(...xs))} ms`
console.log(`\nend-to-end (n=${rows.length}): ${f(rows.map((r) => r.total))}`)
console.log(`  transcribe: ${f(rows.map((r) => r.stt))}`)
console.log(`  first step: ${f(rows.map((r) => r.first))}`)
console.log(`all sources ai: ${rows.every((r) => r.source === 'ai')}; spent $${spent().toFixed(4)}`)
