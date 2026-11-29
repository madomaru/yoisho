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
      temperature: 0.3,
      response_format: { type: 'json_schema', json_schema: { name: o.schemaName, strict: true, schema: o.schema } },
      provider: { require_parameters: true },
      usage: { include: true },
    }),
  })
  const ms = Date.now() - t0
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300)
    record(o.kind, o.model, ms, undefined, `HTTP ${res.status}`)
    throw new Error(`OpenRouter ${res.status}: ${body}`)
  }
  const j = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: Usage }
  record(o.kind, o.model, ms, j.usage)
  const content = j.choices?.[0]?.message?.content ?? ''
  return { data: parseJsonLoose(content) as T, ms, usage: j.usage }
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
