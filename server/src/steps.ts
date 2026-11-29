// /api/steps logic: Haiku for the first step, Sonnet for all steps + finer versions, with validation and fallback.
import { BudgetExceeded } from './budget.ts'
import { config } from './env.ts'
import { estFor, fallbackPlan, fixedSteps, mockPlan, SIT_UP } from './fallback.ts'
import { clip, CLIP_LIMITS, detectLang } from './limits.ts'
import { chatJson, MODELS } from './openrouter.ts'
import { FIRST_SCHEMA, REST_SCHEMA, firstSystemPrompt, systemPrompt, userPromptFirst, userPromptRest, type PromptInput } from './prompts.ts'
import type { FirstResponse, Lang, Posture, RestResponse, Step, StepsRequest } from './types.ts'

const POSTURES: Posture[] = ['lying', 'upright', 'unknown']

export class BadRequest extends Error {}

/** Validates and normalises the request body. */
export function parseRequest(b: unknown): StepsRequest & { resolvedLang: Lang } {
  if (!b || typeof b !== 'object') throw new BadRequest('body must be JSON')
  const r = b as Record<string, unknown>
  if (r.part !== 'first' && r.part !== 'rest') throw new BadRequest("part must be 'first' or 'rest'")
  const task = typeof r.task === 'string' ? r.task.trim().slice(0, 500) : ''
  if (!task) throw new BadRequest('task is required')
  const posture = POSTURES.includes(r.posture as Posture) ? (r.posture as Posture) : 'unknown'
  const lang = r.lang === 'en' || r.lang === 'ja' ? r.lang : 'auto'
  const strArr = (v: unknown) =>
    Array.isArray(v)
      ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, 10).map((x) => x.trim().slice(0, 100))
      : undefined
  const resolvedLang: Lang = lang === 'auto' ? detectLang(task) : lang
  return {
    part: r.part,
    task,
    posture,
    lang,
    firstFixed: typeof r.firstFixed === 'string' && r.firstFixed.trim() ? r.firstFixed.trim().slice(0, 60) : undefined,
    extra: typeof r.extra === 'string' && r.extra.trim() ? r.extra.trim().slice(0, 300) : undefined,
    doneSteps: strArr(r.doneSteps),
    resolvedLang,
  }
}

/** Number of steps to return: 5, or 5 - done (min 1). */
export function stepCount(req: Pick<StepsRequest, 'doneSteps'>): number {
  return Math.max(1, 5 - (req.doneSteps?.length ?? 0))
}

const SIT_RE = /\b(sit|get|wake)\s+up\b|out of (bed|the couch)|起き上が|起きる|体を起こ/i

function cleanStep(x: unknown, lang: Lang): Step | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>
  const text = clip(typeof o.text === 'string' ? o.text : '', CLIP_LIMITS[lang].text, lang)
  if (!text) return null
  const smaller = (Array.isArray(o.smaller) ? o.smaller : [])
    .filter((v): v is string => typeof v === 'string')
    .map((v) => clip(v, CLIP_LIMITS[lang].text, lang))
    .filter(Boolean)
    .slice(0, 3)
  const n = typeof o.estSec === 'number' && Number.isFinite(o.estSec) ? Math.round(o.estSec) : estFor(text)
  return { text, smaller: smaller.length >= 2 ? smaller : [], estSec: Math.min(1800, Math.max(5, n)) }
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/**
 * Repairs model output into exactly `count` steps:
 * trims lengths, removes "sit up" when upright, removes repeats of done/fixed steps,
 * pads from the fixed fallback, and puts firstFixed at index 0.
 */
export function normalizeSteps(
  raw: unknown,
  o: { count: number; lang: Lang; posture: Posture; firstFixed?: string; doneSteps?: string[] },
): Step[] {
  const list = Array.isArray(raw) ? raw : []
  const banned = new Set([...(o.doneSteps ?? []), ...(o.firstFixed ? [o.firstFixed] : [])].map(norm))
  let steps = list.map((x) => cleanStep(x, o.lang)).filter((x): x is Step => !!x)
  steps = steps.filter((s) => !banned.has(norm(s.text)))
  // Upright/unknown: never "sit up". Lying with firstFixed: the fixed step already covers it.
  if (o.posture !== 'lying' || o.firstFixed) steps = steps.filter((s) => !SIT_RE.test(s.text))
  // De-duplicate.
  const seen = new Set<string>()
  steps = steps.filter((s) => (seen.has(norm(s.text)) ? false : (seen.add(norm(s.text)), true)))

  const head: Step[] = o.firstFixed ? [{ text: clip(o.firstFixed, CLIP_LIMITS[o.lang].text, o.lang), smaller: [], estSec: estFor(o.firstFixed) }] : []
  const need = o.count - head.length
  steps = steps.slice(0, Math.max(0, need))
  if (steps.length < need) {
    // Pad with fixed steps that are not already present (skip the fixed "Sit up").
    const pad = fixedSteps(o.posture === 'lying' && !head.length ? 'lying' : 'upright', o.lang).filter(
      (f) => !banned.has(norm(f.text)) && !steps.some((s) => norm(s.text) === norm(f.text)) && !SIT_RE.test(f.text),
    )
    while (steps.length < need && pad.length) steps.push(pad.shift()!)
  }
  return [...head, ...steps]
}

function fixedFor(req: StepsRequest, lang: Lang): string | undefined {
  return req.firstFixed ?? (req.posture === 'lying' && req.part === 'rest' ? SIT_UP[lang] : undefined)
}

function promptInput(req: StepsRequest, lang: Lang, ff?: string): PromptInput {
  const count = stepCount(req)
  const ffActive = ff && !(req.doneSteps ?? []).map(norm).includes(norm(ff))
  // Lying but "Sit up" already done: from here on they are upright.
  const posture: Posture = req.posture === 'lying' && ff && !ffActive ? 'upright' : req.posture
  return {
    task: req.task,
    posture,
    lang,
    count: ffActive ? count - 1 : count,
    firstFixed: ffActive ? ff : undefined,
    extra: req.extra,
    doneSteps: req.doneSteps,
  }
}

const ONE_MORE: Record<Lang, Step[]> = {
  en: [
    { text: 'Do 2 more minutes of it', smaller: ['Pick the next easy bit', 'Do it for 2 minutes'], estSec: 120 },
    { text: 'Do one more small piece', smaller: ['Pick the next easy bit', 'Finish just that one'], estSec: 120 },
  ],
  ja: [
    { text: 'あと2分だけ続ける', smaller: ['次の簡単な所を選ぶ', '2分だけやる'], estSec: 120 },
    { text: 'もう1つだけやる', smaller: ['次の簡単な所を選ぶ', 'それだけ終える'], estSec: 120 },
  ],
}

/** Fallback / mock plan cut to the doneSteps rule and firstFixed. */
function cannedRest(req: StepsRequest, lang: Lang, source: 'mock' | 'fallback'): RestResponse {
  const plan = source === 'mock' ? mockPlan(req.task, req.posture, lang) : fallbackPlan(req.task, req.posture, lang)
  const ff = fixedFor(req, lang)
  let steps = plan.steps
  if (req.doneSteps?.length) {
    const done = new Set(req.doneSteps.map(norm))
    steps = steps.filter((s) => !done.has(norm(s.text))).slice(-stepCount(req))
    if (!steps.length) {
      // Every canned step is already done: offer a generic next step, never a repeat.
      const more = ONE_MORE[lang].find((m) => !done.has(norm(m.text)))
      steps = [more ?? ONE_MORE[lang][0]]
    }
  } else if (ff) {
    steps = [{ text: ff, smaller: [], estSec: estFor(ff) }, ...steps.slice(1)]
  }
  return { ...plan, steps: steps.slice(0, stepCount(req)), ms: 0 }
}

function cleanMeta(d: Record<string, unknown>, req: StepsRequest, lang: Lang) {
  const L = CLIP_LIMITS[lang]
  const fb = fallbackPlan(req.task, req.posture, lang)
  return {
    title: clip(typeof d.title === 'string' ? d.title : '', L.title, lang) || fb.title,
    why: clip(typeof d.why === 'string' ? d.why.replace(/^why:\s*/i, '') : '', L.why, lang) || fb.why,
  }
}

export async function generateRest(input: StepsRequest & { resolvedLang?: Lang }): Promise<RestResponse> {
  const t0 = Date.now()
  const lang = input.resolvedLang ?? (input.lang === 'auto' ? detectLang(input.task) : input.lang)
  if (!config.apiKey) return { ...cannedRest(input, lang, 'mock'), ms: Date.now() - t0 }
  const ff = fixedFor(input, lang)
  const pi = promptInput(input, lang, ff)
  try {
    const { data } = await chatJson<Record<string, unknown>>({
      kind: 'rest',
      model: MODELS.rest,
      system: systemPrompt(lang),
      user: userPromptRest(pi),
      schemaName: 'yoisho_steps',
      schema: REST_SCHEMA,
      maxTokens: 1600,
      timeoutMs: config.restTimeoutMs,
    })
    const steps = normalizeSteps(data.steps, {
      count: stepCount(input),
      lang,
      posture: pi.posture,
      firstFixed: pi.firstFixed,
      doneSteps: input.doneSteps,
    })
    return { ...cleanMeta(data, input, lang), lang, steps, source: 'ai', ms: Date.now() - t0 }
  } catch (e) {
    console.warn(`[rest] fallback: ${e instanceof BudgetExceeded ? e.message : (e as Error).name + ' ' + (e as Error).message}`)
    return { ...cannedRest(input, lang, 'fallback'), ms: Date.now() - t0 }
  }
}

export async function generateFirst(input: StepsRequest & { resolvedLang?: Lang }): Promise<FirstResponse> {
  const t0 = Date.now()
  const lang = input.resolvedLang ?? (input.lang === 'auto' ? detectLang(input.task) : input.lang)
  const canned = (source: 'mock' | 'fallback'): FirstResponse => {
    // Mock/fallback: phone-only tasks can be started lying down (F-10); everything else needs getting up.
    const phoneOnly = /\b(reply|message|text|email|calendar|call)\b|返信|メッセージ|メール|予定|カレンダー/i.test(input.task)
    const lying = input.posture === 'lying' && !(source === 'mock' && phoneOnly)
    const pp: Posture = lying || input.posture !== 'lying' ? input.posture : 'upright'
    const p = source === 'mock' ? mockPlan(input.task, pp, lang) : fallbackPlan(input.task, pp, lang)
    const first = lying ? { text: SIT_UP[lang], smaller: [], estSec: estFor(SIT_UP[lang]) } : p.steps[0]
    return { title: p.title, why: p.why, lang, first, needsUp: lying, source, ms: Date.now() - t0 }
    // (fallback keeps "Sit up" for every lying task: safe default when the AI is unreachable)
  }
  if (!config.apiKey) return canned('mock')
  try {
    const { data } = await chatJson<Record<string, unknown>>({
      kind: 'first',
      model: MODELS.first,
      system: firstSystemPrompt(lang),
      user: userPromptFirst(promptInput(input, lang)),
      schemaName: 'yoisho_first',
      schema: FIRST_SCHEMA,
      maxTokens: 350,
      noReasoning: true,
      fast: true,
      timeoutMs: config.firstTimeoutMs,
    })
    // F-10: only when lying does the model decide whether getting up is needed.
    const needsUp = input.posture === 'lying' && data.needs_up !== false
    const first: Step = needsUp
      ? { text: SIT_UP[lang], smaller: [], estSec: estFor(SIT_UP[lang]) }
      : normalizeSteps([data.first], { count: 1, lang, posture: input.posture === 'lying' ? 'lying' : input.posture })[0]
    return { ...cleanMeta(data, input, lang), lang, first, needsUp, source: 'ai', ms: Date.now() - t0 }
  } catch (e) {
    console.warn(`[first] fallback: ${(e as Error).name} ${(e as Error).message}`)
    return canned('fallback')
  }
}
