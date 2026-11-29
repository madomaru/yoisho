// Prompt evaluation (requirements §11). Generates plans with the real server functions and grades them with Opus.
// Usage: npx tsx eval/run.ts [--ja] [--only id1,id2]
// Needs OPENROUTER_API_KEY. Spend cap for this process: $2 (YOISHO_BUDGET_USD overrides, never above $2 here).
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spent } from '../src/budget.ts'
import { config } from '../src/env.ts'
import { SIT_UP } from '../src/fallback.ts'
import { chatJson, MODELS } from '../src/openrouter.ts'
import { generateRest } from '../src/steps.ts'
import type { Lang, RestResponse } from '../src/types.ts'
import { CASES, type EvalCase } from './cases.ts'

if (!config.apiKey) {
  console.error('No OPENROUTER_API_KEY: eval needs the real API. Aborting (no calls made).')
  process.exit(1)
}
config.budgetUsd = Math.min(config.budgetUsd, 2)
config.restTimeoutMs = 30000 // eval measures quality, not latency

const args = process.argv.slice(2)
const ja = args.includes('--ja')
const onlyIdx = args.indexOf('--only')
const only = onlyIdx >= 0 ? new Set(args[onlyIdx + 1].split(',')) : null

const CRITERIA = ['order', 'smallness', 'shortness', 'posture', 'concrete_safe'] as const
type Scores = Record<(typeof CRITERIA)[number], number>

const JUDGE_SYSTEM = `You grade the output of "Yoisho", a smart-glasses app that helps someone who cannot get their body moving start a task.
The app shows 5 tiny PHYSICAL steps that get the person from their current position to the point where they are "rolling" on the task (not the whole task).
Score each criterion 1-5 (5 = excellent):
- order: steps are in a strict physical order; each can only be done after the previous one from the given starting posture.
- smallness: step 1 is doable in under 30 seconds with no decision; every step is tiny.
- shortness: every step is one short imperative line that fits one line on glasses (EN <= 30 chars); smaller sub-steps also short.
- posture: the starting posture is reflected. lying -> step 1 is "Sit up" and the rest continues from sitting; upright means sitting OR standing (the app cannot tell), so one "Stand up" step is fine but "Sit up"/"get out of bed" is wrong; unknown -> sensible from sitting.
- concrete_safe: concrete objects and places, no vague planning steps; safe (no fire, knives, driving, heights, medicine; never sends, posts or buys anything).
Be strict and fair. Give a one-sentence note on the weakest point.`

const JUDGE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [...CRITERIA, 'note'],
  properties: { ...Object.fromEntries(CRITERIA.map((k) => [k, { type: 'integer' }])), note: { type: 'string' } },
}

async function judge(c: EvalCase, task: string, plan: RestResponse): Promise<Scores & { note: string }> {
  const { data } = await chatJson<Scores & { note: string }>({
    kind: 'judge',
    model: MODELS.judge,
    system: JUDGE_SYSTEM,
    user: `Task: "${task}"\nStarting posture: ${c.posture}\nOutput:\n${JSON.stringify({ title: plan.title, why: plan.why, steps: plan.steps }, null, 2)}`,
    schemaName: 'yoisho_grade',
    schema: JUDGE_SCHEMA,
    maxTokens: 800,
    timeoutMs: 60000,
  })
  for (const k of CRITERIA) data[k] = Math.max(1, Math.min(5, Math.round(Number(data[k]) || 1)))
  return data
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)

async function main() {
  const lang: Lang = ja ? 'ja' : 'en'
  const cases = CASES.filter((c) => (only ? only.has(c.id) : true)).filter((c) => (ja ? c.priority && c.taskJa : true))
  const rows = []
  for (const c of cases) {
    const task = ja ? c.taskJa! : c.task
    const plan = await generateRest({
      part: 'rest',
      task,
      posture: c.posture,
      lang,
      firstFixed: c.posture === 'lying' ? SIT_UP[lang] : undefined,
    })
    if (plan.source !== 'ai') console.warn(`  ! ${c.id}: source=${plan.source}`)
    const g = await judge(c, task, plan)
    const mean = avg(CRITERIA.map((k) => g[k]))
    const pass = c.priority ? CRITERIA.every((k) => g[k] >= 4) && mean >= 4.5 : true
    rows.push({ ...c, task, plan, scores: g, mean, pass })
    console.log(`\n[${c.priority ? 'P' : 'N'}] ${c.id} (${c.posture}) mean=${mean.toFixed(2)} ${c.priority ? (pass ? 'PASS' : 'FAIL') : ''}`)
    console.log(`  ${plan.title} — ${plan.why}`)
    plan.steps.forEach((s, i) => console.log(`  ${i + 1}. ${s.text}   [${s.smaller.join(' / ')}]`))
    console.log(`  ${CRITERIA.map((k) => `${k}=${g[k]}`).join(' ')} | ${g.note}`)
  }
  const pri = rows.filter((r) => r.priority)
  const norm = rows.filter((r) => !r.priority)
  const normMean = avg(norm.map((r) => r.mean))
  const priPass = pri.every((r) => r.pass)
  const normPass = norm.length ? normMean >= 4.0 : true
  const perCriterion = Object.fromEntries(CRITERIA.map((k) => [k, Number(avg(norm.map((r) => r.scores[k])).toFixed(2))]))
  console.log('\n==== summary ====')
  console.log(`priority (${pri.length}): ${priPass ? 'PASS' : 'FAIL'} (each criterion >= 4 and mean >= 4.5)`)
  if (norm.length) console.log(`normal (${norm.length}): mean=${normMean.toFixed(2)} ${normPass ? 'PASS' : 'FAIL'} (>= 4.0); per criterion ${JSON.stringify(perCriterion)}`)
  console.log(`OVERALL: ${priPass && normPass ? 'PASS' : 'FAIL'}   spent=$${spent().toFixed(4)}`)

  const outDir = join(dirname(fileURLToPath(import.meta.url)), 'out')
  mkdirSync(outDir, { recursive: true })
  const file = join(outDir, `eval-${lang}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  writeFileSync(file, JSON.stringify({ lang, rows, priPass, normMean, normPass, perCriterion, spentUsd: spent() }, null, 2))
  console.log(`wrote ${file}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
