// Live transcription (F-01, interfaces §2.1): collect PCM while listening,
// every ~1 s POST everything so far (final=0) for a partial, drop stale seq
// responses, and on finish() POST the last one with final=1.
// No silence auto-send (F-01 revised 2026-11-29): the user taps to send.
import type { TranscribeResponse } from '../shared/types'
import { SAMPLE_RATE, concatBytes, encodeWav } from './wav'

export interface TranscriberDeps {
  fetch: typeof fetch
  /** Language hint: 'auto' | 'en' | 'ja'. */
  lang: () => string
  onPartial: (text: string) => void
  intervalMs?: number
  /** Stop collecting after this much audio (memory cap; we do not auto-send). */
  maxMs?: number
  finalTimeoutMs?: number
  partialTimeoutMs?: number
  setInterval?: (fn: () => void, ms: number) => unknown
  clearInterval?: (h: unknown) => void
}

export interface Transcriber {
  start(): void
  push(pcm: Uint8Array): void
  /** Final transcription, or null when the server could not be reached. */
  finish(): Promise<TranscribeResponse | null>
  cancel(): void
  readonly active: boolean
  readonly bytes: number
}

export function createTranscriber(d: TranscriberDeps): Transcriber {
  const intervalMs = d.intervalMs ?? 1000
  const maxBytes = ((d.maxMs ?? 60_000) / 1000) * SAMPLE_RATE * 2
  const setI = d.setInterval ?? ((fn, ms) => setInterval(fn, ms))
  const clearI = d.clearInterval ?? (h => clearInterval(h as ReturnType<typeof setInterval>))

  let chunks: Uint8Array[] = []
  let bytes = 0
  let sentBytes = 0
  let seq = 0
  let applied = 0
  let inFlight = false
  let active = false
  let generation = 0
  let timer: unknown = null

  async function post(final: boolean, s: number, gen: number, timeoutMs: number): Promise<TranscribeResponse | null> {
    const wav = encodeWav(concatBytes(chunks))
    const ctrl = new AbortController()
    const to = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const q = `final=${final ? 1 : 0}&seq=${s}&lang=${encodeURIComponent(d.lang())}`
      const res = await d.fetch(`/api/transcribe?${q}`, {
        method: 'POST',
        headers: { 'Content-Type': 'audio/wav' },
        body: wav as unknown as BodyInit,
        signal: ctrl.signal,
      })
      if (!res.ok) return null
      const json = (await res.json()) as TranscribeResponse
      if (gen !== generation) return null
      return json
    } catch {
      return null
    } finally {
      clearTimeout(to)
    }
  }

  async function partial() {
    if (!active || inFlight || bytes === sentBytes || bytes === 0) return
    inFlight = true
    sentBytes = bytes
    const s = ++seq
    const gen = generation
    const r = await post(false, s, gen, d.partialTimeoutMs ?? 5000)
    inFlight = false
    if (!r || !active || gen !== generation) return
    const rs = typeof r.seq === 'number' ? r.seq : s
    if (rs <= applied) return // stale
    applied = rs
    d.onPartial(r.text ?? '')
  }

  function stopTimer() {
    if (timer !== null) clearI(timer)
    timer = null
  }

  return {
    start() {
      generation++
      chunks = []
      bytes = 0
      sentBytes = 0
      seq = 0
      applied = 0
      inFlight = false
      active = true
      stopTimer()
      timer = setI(() => void partial(), intervalMs)
    },
    push(pcm) {
      if (!active || bytes >= maxBytes) return
      chunks.push(pcm)
      bytes += pcm.length
    },
    async finish() {
      if (!active) return null
      active = false
      stopTimer()
      const gen = generation
      const s = ++seq
      applied = s // any partial still in flight is now stale
      if (bytes === 0) return { text: '', lang: null, final: true, seq: s, ms: 0 }
      return post(true, s, gen, d.finalTimeoutMs ?? 10_000)
    },
    cancel() {
      active = false
      generation++
      stopTimer()
      chunks = []
      bytes = 0
    },
    get active() {
      return active
    },
    get bytes() {
      return bytes
    },
  }
}
