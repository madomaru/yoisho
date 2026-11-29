// Fixed 5 steps per posture / language (N-04), used when /api/steps can't be reached.
// Content mirrors server/src/fallback.ts (FIXED, estFor, fallbackTitle, why) so the
// app and the server fall back to the same plan.
import { SIT_UP } from '../shared/fixedSteps'
import type { FirstResponse, Lang, Posture, RestResponse, Step, StepsRequest } from '../shared/types'

/** Rough default duration for canned steps (F-14). Same as the server. */
export function estFor(text: string): number {
  if (/2 ?min|2分/.test(text)) return 120
  if (/^(sit up|起き上がる)$/i.test(text.trim())) return 10
  return 30
}

const s = (text: string, ...smaller: string[]): Step => ({ text, smaller, estSec: estFor(text) })

const FIXED: Record<Lang, Record<'lying' | 'upright', Step[]>> = {
  en: {
    lying: [
      s('Sit up'),
      s('Put both feet on the floor', 'Swing your legs over', 'Press your feet down'),
      s('Stand up', 'Lean forward', 'Push up with your legs'),
      s('Walk to where the task is', 'Turn toward it', 'Take the first few steps'),
      s('Touch the first thing you need', 'Look for it', 'Pick it up'),
    ],
    upright: [
      s('Put your phone face down', 'Lock the screen', 'Set it down'),
      s('Stand up', 'Lean forward', 'Push up with your legs'),
      s('Walk to where the task is', 'Turn toward it', 'Take the first few steps'),
      s('Touch the first thing you need', 'Look for it', 'Pick it up'),
      s('Do just 2 minutes of it', 'Start with the easiest bit', 'Keep going until 2 min'),
    ],
  },
  ja: {
    lying: [
      s('起き上がる'),
      s('両足を床につける', '足を床へ下ろす', '足の裏で床を押す'),
      s('立ち上がる', '前にかがむ', '足で押して立つ'),
      s('やる場所へ歩く', 'その方を向く', '数歩あるく'),
      s('最初に使う物にさわる', '物を探す', '手に取る'),
    ],
    upright: [
      s('スマホを伏せて置く', '画面を消す', '机に置く'),
      s('立ち上がる', '前にかがむ', '足で押して立つ'),
      s('やる場所へ歩く', 'その方を向く', '数歩あるく'),
      s('最初に使う物にさわる', '物を探す', '手に取る'),
      s('2分だけやってみる', '一番楽な所から', '2分まで続ける'),
    ],
  },
}

const WHY: Record<Lang, string> = { en: 'Just get your body moving', ja: 'まず体を動かすだけ' }
const TITLE_MAX: Record<Lang, number> = { en: 24, ja: 12 }

export function langOf(req: Pick<StepsRequest, 'lang' | 'task'>): Lang {
  if (req.lang === 'en' || req.lang === 'ja') return req.lang
  return /[぀-ヿ㐀-鿿]/.test(req.task) ? 'ja' : 'en'
}

export function fallbackTitle(task: string, lang: Lang): string {
  const t = task.trim().replace(/\s+/g, ' ')
  if (!t) return lang === 'ja' ? '今やること' : 'Your task'
  const cleaned =
    lang === 'en'
      ? t.replace(/^(i\s+(really\s+)?(need|have|want|should|must|gotta|ought)\s+(to\s+)?|i'?ll\s+|let'?s\s+)/i, '')
      : t.replace(/(しないと|しなきゃ|しなければ|したい|する)[。！!]*$/, '')
  const cap = lang === 'en' ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : cleaned
  const chars = [...cap]
  return chars.length > TITLE_MAX[lang] ? chars.slice(0, TITLE_MAX[lang]).join('') : cap
}

export function fallbackSteps(posture: Posture, lang: Lang, firstFixed?: string): Step[] {
  const steps = FIXED[lang][posture === 'lying' ? 'lying' : 'upright'].map(x => ({ ...x, smaller: [...x.smaller] }))
  if (firstFixed) steps[0] = { text: firstFixed, smaller: [], estSec: estFor(firstFixed) }
  else if (posture === 'lying') steps[0] = SIT_UP[lang]
  return steps
}

export function fallbackRest(req: StepsRequest): RestResponse {
  const lang = langOf(req)
  let steps = fallbackSteps(req.firstFixed ? 'lying' : req.posture, lang, req.firstFixed)
  if (req.doneSteps?.length) {
    const done = new Set(req.doneSteps)
    const left = steps.filter(x => !done.has(x.text))
    const n = Math.max(1, 5 - req.doneSteps.length)
    steps = (left.length ? left : FIXED[lang].upright.slice(-1)).slice(0, n)
  }
  return { title: fallbackTitle(req.task, lang), why: WHY[lang], lang, steps, source: 'fallback', ms: 0 }
}

export function fallbackFirst(req: StepsRequest): FirstResponse {
  const lang = langOf(req)
  return {
    title: fallbackTitle(req.task, lang),
    why: WHY[lang],
    lang,
    first: fallbackSteps(req.posture, lang)[0],
    // F-10: without the AI we can't tell; lying → ask to sit up (safe default, N-04).
    needsUp: req.posture === 'lying',
    source: 'fallback',
    ms: 0,
  }
}
