// Latency (N-01): 10 runs of first (Haiku) and rest (Sonnet) in parallel, as the app calls them for upright posture.
// Usage: npx tsx eval/latency.ts [runs=10]
// Needs OPENROUTER_API_KEY. ~$0.01 per run. Spend cap for this process: $1.
import { spent } from '../src/budget.ts'
import { config } from '../src/env.ts'
import { generateFirst, generateRest } from '../src/steps.ts'

if (!config.apiKey) {
  console.error('No OPENROUTER_API_KEY: latency test needs the real API. Aborting (no calls made).')
  process.exit(1)
}
config.budgetUsd = Math.min(config.budgetUsd, 1)

const runs = Number(process.argv[2]) || 10
const tasks = ['I need to pack for my business trip tomorrow', 'I should wash the dishes', 'Take out the trash', 'Go to the gym']
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

const first: number[] = []
const full: number[] = []
for (let i = 0; i < runs; i++) {
  const task = tasks[i % tasks.length]
  const t0 = Date.now()
  let tFirst = 0
  const req = { task, posture: 'upright' as const, lang: 'en' as const }
  const [f, r] = await Promise.all([
    generateFirst({ ...req, part: 'first' }).then((x) => ((tFirst = Date.now() - t0), x)),
    generateRest({ ...req, part: 'rest' }),
  ])
  const tFull = Date.now() - t0
  first.push(tFirst)
  full.push(tFull)
  console.log(`run ${i + 1}: first=${tFirst}ms (${f.source}) full=${tFull}ms (${r.source})  "${f.first.text}"`)
}
console.log(`\nmedian time to first step: ${median(first)}ms   median full plan: ${median(full)}ms   (n=${runs})`)
console.log(`lying posture: first step is shown instantly (fixed "Sit up"), 0ms of AI wait.`)
console.log(`spent=$${spent().toFixed(4)}`)
