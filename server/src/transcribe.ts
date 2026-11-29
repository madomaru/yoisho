/*
 * Speech-to-text via OpenRouter (researched 2026-11-29 from https://openrouter.ai/docs/guides/overview/multimodal/stt.md
 * and https://openrouter.ai/api/v1/models?output_modalities=transcription).
 *
 * - Endpoint: POST https://openrouter.ai/api/v1/audio/transcriptions   (dedicated STT endpoint, not chat completions)
 * - Model id: openai/whisper-large-v3-turbo   (modality "audio->transcription")
 * - Request (JSON): { model, input_audio: { data: <base64 raw bytes, no data: URI>, format: 'wav' }, language?: 'en'|'ja',
 *                     prompt?, temperature?, response_format?: 'json'|'verbose_json' }
 *   (also accepts OpenAI-style multipart/form-data with `file`.)
 * - Response: { text: string, usage: { seconds: number, cost: number } }   (`language` only with verbose_json)
 * - Providers for this model (GET /api/v1/models/openai/whisper-large-v3-turbo/endpoints):
 *     DeepInfra $0.00000333/s (~$0.012/h), Groq $0.0000111/s (~$0.04/h), PrimeIntellect $0.0000111/s.
 *   NOTE: the docs say provider routing preferences (order/only/ignore) are NOT applied to transcription requests,
 *   so we cannot pin Groq; OpenRouter picks the provider. Cost is tiny either way.
 * - Upstream timeout 60 s; multipart cap 25 MB. Our clips are a few seconds of 16 kHz mono WAV.
 *
 * Privacy (N-06): the audio buffer lives only in memory for the duration of the request and is never written anywhere.
 * The STT backend is behind `SttAdapter` so it can be swapped.
 */
import { record } from './budget.ts'
import { assertBudget } from './budget.ts'
import { config } from './env.ts'
import { MOCK_TRANSCRIPT } from './fallback.ts'
import { detectLang } from './limits.ts'
import { API, headers, MODELS } from './openrouter.ts'
import type { Lang, TranscribeResponse } from './types.ts'

export interface SttAdapter {
  transcribe(wav: Buffer, lang: Lang | null): Promise<string>
}

export const openRouterStt: SttAdapter = {
  async transcribe(wav, lang) {
    assertBudget()
    const t0 = Date.now()
    const res = await fetch(`${API}/audio/transcriptions`, {
      method: 'POST',
      headers: headers(),
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        model: MODELS.stt,
        input_audio: { data: wav.toString('base64'), format: 'wav' },
        ...(lang ? { language: lang } : {}),
        temperature: 0,
      }),
    })
    const ms = Date.now() - t0
    if (!res.ok) {
      record('stt', MODELS.stt, ms, undefined, `HTTP ${res.status}`)
      throw new Error(`OpenRouter STT ${res.status}: ${(await res.text()).slice(0, 200)}`)
    }
    const j = (await res.json()) as { text?: string; usage?: { seconds?: number; cost?: number } }
    record('stt', MODELS.stt, ms, j.usage)
    return (j.text ?? '').trim()
  },
}

export let stt: SttAdapter = openRouterStt
export function setSttAdapter(a: SttAdapter) {
  stt = a
}

// Whisper "hears" these on silence / noise. Treat as nothing heard.
const HALLUCINATIONS = [
  /^(thank you|thanks)( (so much|for watching))?[.!]*$/i,
  /^(you|bye|\.|okay)[.!]*$/i,
  /^ご視聴ありがとうございました[。]*$/,
  /^(はい|ありがとうございました)[。]*$/,
]

export function cleanTranscript(t: string): string {
  const s = t.replace(/\s+/g, ' ').trim()
  return HALLUCINATIONS.some((r) => r.test(s)) ? '' : s
}

/** Canned partials: the mock sentence grows with seq; final returns it whole. */
export function mockTranscript(lang: Lang, seq: number, final: boolean): string {
  const full = MOCK_TRANSCRIPT[lang]
  if (final) return full
  const units = lang === 'ja' ? [...full] : full.split(' ')
  const per = lang === 'ja' ? 4 : 2
  const n = Math.min(units.length, (seq + 1) * per)
  return units.slice(0, n).join(lang === 'ja' ? '' : ' ')
}

const WAV_HEADER = 44

export async function handleTranscribe(
  wav: Buffer,
  q: { final: boolean; lang: 'auto' | Lang; seq: number },
): Promise<TranscribeResponse> {
  const t0 = Date.now()
  const hint: Lang | null = q.lang === 'auto' ? null : q.lang
  if (!config.apiKey) {
    const lang = hint ?? 'en'
    return { text: mockTranscript(lang, q.seq, q.final), lang, final: q.final, seq: q.seq, ms: Date.now() - t0 }
  }
  // < ~0.25 s of 16 kHz/16-bit audio: nothing to send.
  if (wav.length < WAV_HEADER + 8000) return { text: '', lang: hint, final: q.final, seq: q.seq, ms: Date.now() - t0 }
  const text = cleanTranscript(await stt.transcribe(wav, hint))
  return { text, lang: text ? (hint ?? detectLang(text)) : hint, final: q.final, seq: q.seq, ms: Date.now() - t0 }
}
