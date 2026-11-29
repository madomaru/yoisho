// Checks that data_collection: 'deny' still routes Haiku (first) and Sonnet (rest). A few cents at most.
// Usage: npx tsx eval/privacy-check.ts
import { spent } from '../src/budget.ts'
import { generateFirst, generateRest, parseRequest } from '../src/steps.ts'

const first = parseRequest({ part: 'first', task: 'I should wash the dishes', posture: 'upright', lang: 'en' })
for (let i = 0; i < 3; i++) {
  const r = await generateFirst(first)
  console.log(`first #${i + 1}: source=${r.source} ${r.ms}ms "${r.first.text}"`)
}
const rest = await generateRest(parseRequest({ part: 'rest', task: '皿洗いしないと', posture: 'upright', lang: 'ja' }))
console.log(`rest: source=${rest.source} ${rest.ms}ms steps=${rest.steps.length}`)
console.log(`spent $${spent().toFixed(4)}`)
