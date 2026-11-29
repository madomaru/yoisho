// In-process spend tracker. Hard budget for the day is $10; we refuse paid calls past config.budgetUsd ($8).
import { config } from './env.ts'

// USD per token (from https://openrouter.ai/api/v1/models, 2026-11-29). Used only when OpenRouter omits usage.cost.
const PRICE: Record<string, { in: number; out: number }> = {
  'anthropic/claude-haiku-5.5': { in: 0.0000001, out: 0.0000005 },
  'anthropic/claude-sonnet-5.5': { in: 0.000002, out: 0.00001 },
  'anthropic/claude-opus-5.5': { in: 0.000004, out: 0.00002 },
}

let totalUsd = 0
let calls = 0

export class BudgetExceeded extends Error {
  constructor() {
    super(`budget exceeded ($${totalUsd.toFixed(4)} >= $${config.budgetUsd})`)
  }
}

export function assertBudget(): void {
  if (totalUsd >= config.budgetUsd) throw new BudgetExceeded()
}

export interface Usage {
  prompt_tokens?: number
  completion_tokens?: number
  total_tokens?: number
  cost?: number
  seconds?: number
}

export function estimateCost(model: string, u: Usage | undefined): number {
  if (!u) return 0
  if (typeof u.cost === 'number') return u.cost
  const p = PRICE[model]
  if (!p) return 0
  return (u.prompt_tokens ?? 0) * p.in + (u.completion_tokens ?? 0) * p.out
}

/** Records one paid call and prints a single log line. */
export function record(kind: string, model: string, ms: number, u: Usage | undefined, note = ''): number {
  const cost = estimateCost(model, u)
  totalUsd += cost
  calls++
  const tok = u?.prompt_tokens != null ? ` tok=${u.prompt_tokens}/${u.completion_tokens}` : ''
  const sec = u?.seconds != null ? ` audio=${u.seconds}s` : ''
  console.log(
    `[${kind}] ${model} ${ms}ms${tok}${sec} cost=$${cost.toFixed(5)} total=$${totalUsd.toFixed(4)} (${calls} calls)${note ? ' ' + note : ''}`,
  )
  return cost
}

export function spent(): number {
  return totalUsd
}

export function resetBudget(): void {
  totalUsd = 0
  calls = 0
}
