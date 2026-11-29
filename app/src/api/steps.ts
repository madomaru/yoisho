// /api/steps client (interfaces §2.2). Never throws: on timeout / error /
// malformed JSON it returns the fixed fallback steps (N-04).
import type { FirstResponse, RestResponse, Step, StepsRequest } from '../shared/types'
import { fallbackFirst, fallbackRest } from './fallback'

export const FIRST_TIMEOUT_MS = 4000
export const REST_TIMEOUT_MS = 12000

type Fetch = typeof fetch

async function postJson(f: Fetch, body: StepsRequest, timeoutMs: number): Promise<unknown> {
  const ctrl = new AbortController()
  const to = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await f('/api/steps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(to)
  }
}

const isStep = (x: any): x is Step => x && typeof x.text === 'string' && x.text.trim() !== ''
const cleanStep = (x: Step): Step => ({
  text: x.text.trim(),
  smaller: Array.isArray(x.smaller) ? x.smaller.filter(s => typeof s === 'string' && s.trim()) : [],
  estSec: typeof x.estSec === 'number' && Number.isFinite(x.estSec) && x.estSec > 0 ? x.estSec : 0,
})

export async function fetchFirst(body: StepsRequest, f: Fetch = fetch, timeoutMs = FIRST_TIMEOUT_MS): Promise<FirstResponse> {
  try {
    const r = (await postJson(f, body, timeoutMs)) as FirstResponse
    if (!isStep(r?.first)) throw new Error('bad first')
    const fb = fallbackFirst(body)
    const needsUp = typeof r.needsUp === 'boolean' ? r.needsUp : fb.needsUp
    return { ...fb, ...r, needsUp: body.posture === 'lying' && needsUp, first: cleanStep(r.first) }
  } catch {
    return fallbackFirst(body)
  }
}

export async function fetchRest(body: StepsRequest, f: Fetch = fetch, timeoutMs = REST_TIMEOUT_MS): Promise<RestResponse> {
  try {
    const r = (await postJson(f, body, timeoutMs)) as RestResponse
    if (!Array.isArray(r?.steps) || !r.steps.every(isStep) || r.steps.length === 0) throw new Error('bad rest')
    const fb = fallbackRest(body)
    return { ...fb, ...r, title: r.title || fb.title, why: r.why ?? fb.why, steps: r.steps.map(cleanStep) }
  } catch {
    return fallbackRest(body)
  }
}
