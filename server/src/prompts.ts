// Prompts for step generation. This is the product's core: tune here (requirements §11).
import { LIMITS } from './limits.ts'
import type { Lang, Posture } from './types.ts'

export interface PromptInput {
  task: string
  posture: Posture
  lang: Lang
  /** How many steps the model must write (after removing firstFixed / doneSteps). */
  count: number
  firstFixed?: string
  extra?: string
  doneSteps?: string[]
}

const CORE = `You are Yoisho, a gentle coach on smart glasses for someone who knows what they need to do but whose body will not move (lying on the couch, scrolling short videos, watching TV).

Your job is NOT to plan the whole task. You only write the first tiny PHYSICAL steps that take the person from where they are right now to the point where their body is moving and they are "rolling" on the task. After that they continue on their own.

Rules for steps:
- Strict physical order: each step can only be done after the previous one, from the person's current body position and place.
- Step 1 must take under 30 seconds and need no decision (e.g. "Put your phone face down", "Stand up").
- Every step is ONE short imperative line, one action, concrete objects and places ("Pull out your suitcase", not "Get organized").
- No planning, thinking, deciding, list-making or "make a plan" steps. Bodies move; minds follow.
- The last step is the first real touch of the task itself (open the suitcase, turn on the tap, open the document), not finishing it.
- Safe only: never fire, stove, knives or blades, driving, ladders or heights, medicine, alcohol, electrical work, or anything risky. Never send, post, pay, buy or order anything; the person only does small physical moves. If the task itself involves sending or buying, stop at opening the app or writing a draft, and never press send or buy.
- Kind, plain words. No emoji, no numbering, no trailing period.
- "smaller": for each step, 2 or 3 even finer physical sub-steps that together do that step; the first one under 10 seconds.
- "why": one short, warm line about the purpose (what gets better once it is done), not an instruction. Do not start with "why".
- "title": a short name of the task for a heading.`

function lengthRules(lang: Lang): string {
  const L = LIMITS[lang]
  if (lang === 'ja')
    return `Language: write title, why, steps and smaller in natural Japanese (casual, plain form like 「立ち上がる」「スマホを伏せる」).
Length (the glasses show one line only): each step and sub-step at most ${L.text} Japanese characters; title at most ${L.title} characters; why at most ${L.why} characters. Shorter is better.`
  return `Language: write title, why, steps and smaller in English.
Length (the glasses show one line only): each step and sub-step at most ${L.text} characters, ideally 2-5 words; title at most ${L.title} characters; why at most ${L.why} characters. Shorter is better.`
}

function postureRules(p: Posture, firstFixed?: string): string {
  if (p === 'lying' && firstFixed)
    return `Body position: the person was lying down and step 1 "${firstFixed}" is already given and shown. They have JUST SAT UP. Your steps continue from sitting up (e.g. feet on the floor, stand up, walk to ...). Do not repeat "${firstFixed}".`
  if (p === 'lying') return `Body position: the person is lying down. Step 1 must be sitting up.`
  if (p === 'upright')
    return `Body position: the person is already sitting or standing. NEVER include "sit up" or "get up out of bed" style steps.`
  return `Body position: unknown, most likely sitting (on a couch or chair) with a phone. Do not include "sit up".`
}

export function systemPrompt(lang: Lang): string {
  return `${CORE}\n\n${lengthRules(lang)}\n\nReply with JSON only, matching the schema.`
}

export function userPromptRest(i: PromptInput): string {
  const lines = [`Task (their own words): "${i.task}"`]
  if (i.extra) lines.push(`They added: "${i.extra}"`)
  lines.push(postureRules(i.posture, i.firstFixed))
  if (i.doneSteps?.length)
    lines.push(
      `Already done (do not repeat these; continue right after them): ${i.doneSteps.map((d) => `"${d}"`).join(', ')}`,
    )
  const which = i.firstFixed ? `steps 2-${i.count + 1}` : `exactly ${i.count} steps`
  lines.push(`Write ${which} — exactly ${i.count} items in "steps".`)
  return lines.join('\n')
}

export function userPromptFirst(i: PromptInput): string {
  const lines = [`Task (their own words): "${i.task}"`]
  if (i.extra) lines.push(`They added: "${i.extra}"`)
  lines.push(postureRules(i.posture))
  lines.push(`Write ONLY the very first step (the one that takes under 30 seconds), plus title and why. Be fast and short.`)
  return lines.join('\n')
}

const stepSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['text', 'smaller'],
  properties: {
    text: { type: 'string' },
    smaller: { type: 'array', items: { type: 'string' } },
  },
}

export const REST_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'why', 'steps'],
  properties: {
    title: { type: 'string' },
    why: { type: 'string' },
    steps: { type: 'array', items: stepSchema },
  },
}

export const FIRST_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'why', 'first'],
  properties: {
    title: { type: 'string' },
    why: { type: 'string' },
    first: stepSchema,
  },
}
