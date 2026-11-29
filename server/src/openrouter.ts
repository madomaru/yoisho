// Thin OpenRouter client: chat completions with structured JSON output.
import { assertBudget, record, type Usage } from './budget.ts'
import { config } from './env.ts'

export const API = 'https://openrouter.ai/api/v1'

export const MODELS = {
  first: 'anthropic/claude-haiku-5.5',
  rest: 'anthropic/claude-sonnet-5.5',
  judge: 'anthropic/claude-opus-5.5',
  stt: 'openai/whisper-large-v3-turbo',
} as const

export function headers(): Record<string, string> {
  return {
    Authorization: `Bearer ${config.apiKey}`,
    'Content-Type': 'application/json',
    'X-Title': 'Yoisho',
  }
}

export interface ChatOpts {
  model: string
  system: string
  user: string
  schemaName: string
  schema: object
  maxTokens: number
  timeoutMs: number
  kind: string
  noReasoning?: boolean
  fast?: boolean
}

/** Calls chat completions and returns the parsed JSON object. Throws on timeout / HTTP error / bad JSON. */
export async function chatJson<T = unknown>(o: ChatOpts): Promise<{ data: T; ms: number; usage?: Usage }> {
  assertBudget()
  const t0 = Date.now()
  const res = await fetch(`${API}/chat/completions`, {
    method: 'POST',
    headers: headers(),
    signal: AbortSignal.timeout(o.timeoutMs),
    body: JSON.stringify({
      model: o.model,
      messages: [
        { role: 'system', content: o.system },
        { role: 'user', content: o.user },
      ],
      max_tokens: o.maxTokens,
      response_format: { type: 'json_schema', json_schema: { name: o.schemaName, strict: true, schema: o.schema } },
      // Fast path (first step): let OpenRouter pick the lowest-latency provider (measured: median 1.54 s → 1.37 s).
      // data_collection deny: skip providers that store or train on prompts (privacy, N-06).
      provider: { require_parameters: true, data_collection: 'deny', ...(o.fast ? { sort: 'latency' } : {}) },
      // Haiku: some providers think by default and spend max_tokens on hidden reasoning (empty content).
      // Sonnet 5.5 rejects disabling it, so this is opt-in per call.
      ...(o.noReasoning ? { reasoning: { enabled: false } } : {}),
      usage: { include: true },
    }),
  })
  if (!res.ok) {
    const ms = Date.now() - t0
    const body = (await res.text()).slice(0, 300)
    record(o.kind, o.model, ms, undefined, `HTTP ${res.status}`)
    throw new Error(`OpenRouter ${res.status}: ${body}`)
  }
  const j = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: Usage; provider?: string }
  const ms = Date.now() - t0 // includes the body: the model streams it, so this is the real wait
  record(o.kind, o.model, ms, j.usage, j.provider)
  const content = j.choices?.[0]?.message?.content ?? ''
  try {
    return { data: parseJsonLoose(content) as T, ms, usage: j.usage }
  } catch (e) {
    // Length only: the content is built from what the user said (N-06), so it stays out of the logs.
    console.warn(`[${o.kind}] bad JSON from ${j.provider ?? '?'} (${content.length} chars)`)
    throw e
  }
}

/** Parses JSON, tolerating ```json fences or leading prose. */
export function parseJsonLoose(s: string): unknown {
  try {
    return JSON.parse(s)
  } catch {
    const a = s.indexOf('{')
    const b = s.lastIndexOf('}')
    if (a >= 0 && b > a) return JSON.parse(s.slice(a, b + 1))
    throw new Error('model did not return JSON')
  }
}
