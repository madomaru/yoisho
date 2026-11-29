// Fixed 5 steps per posture / language (N-04), used when /api/steps can't be reached.
import { SIT_UP } from '../shared/fixedSteps'
import type { FirstResponse, Lang, Posture, RestResponse, Step, StepsRequest } from '../shared/types'

const UPRIGHT: Record<Lang, Step[]> = {
  en: [
    { text: 'Put your phone face down', smaller: ['Lock the screen', 'Turn it over'] },
    { text: 'Stand up', smaller: ['Feet flat on the floor', 'Push up and stand'] },
    { text: 'Walk to where it happens', smaller: ['Turn toward it', 'Take ten steps'] },
    { text: 'Pick up the first thing', smaller: ['Look for it', 'Hold it in your hand'] },
    { text: 'Do it for two minutes', smaller: ['Start the first move', 'Keep going a bit'] },
  ],
  ja: [
    { text: 'スマホを伏せる', smaller: ['画面を消す', '裏返して置く'] },
    { text: '立ち上がる', smaller: ['足を床につける', '立つ'] },
    { text: 'やる場所へ歩く', smaller: ['そっちを向く', '10歩あるく'] },
    { text: '最初の物を手に取る', smaller: ['探す', '手に持つ'] },
    { text: '2分だけやる', smaller: ['最初の動きをする', '少し続ける'] },
  ],
}

const LYING_AFTER: Record<Lang, Step[]> = {
  en: [
    { text: 'Feet on the floor', smaller: ['Swing your legs over', 'Feel the floor'] },
    { text: 'Stand up', smaller: ['Lean forward', 'Push up and stand'] },
    { text: 'Walk to where it happens', smaller: ['Turn toward it', 'Take ten steps'] },
    { text: 'Do the first small thing', smaller: ['Pick it up', 'Start for one minute'] },
  ],
  ja: [
    { text: '足を床につける', smaller: ['足を下ろす', '床を感じる'] },
    { text: '立ち上がる', smaller: ['前にかがむ', '立つ'] },
    { text: 'やる場所へ歩く', smaller: ['そっちを向く', '10歩あるく'] },
    { text: '最初の小さなことをする', smaller: ['手に取る', '1分だけやる'] },
  ],
}

const WHY: Record<Lang, string> = { en: 'so later you can relax', ja: 'あとで楽になるため' }

export function langOf(req: Pick<StepsRequest, 'lang' | 'task'>): Lang {
  if (req.lang === 'en' || req.lang === 'ja') return req.lang
  return /[぀-ヿ㐀-鿿]/.test(req.task) ? 'ja' : 'en'
}

function title(task: string, lang: Lang): string {
  const max = lang === 'ja' ? 12 : 24
  const t = task.trim().replace(/\s+/g, ' ')
  return [...t].length > max ? [...t].slice(0, max).join('') : t
}

export function fallbackSteps(posture: Posture, lang: Lang, firstFixed?: string): Step[] {
  if (posture === 'lying' || firstFixed) {
    const first = firstFixed ? { text: firstFixed, smaller: [] } : SIT_UP[lang]
    return [first, ...LYING_AFTER[lang]]
  }
  return UPRIGHT[lang]
}

export function fallbackRest(req: StepsRequest): RestResponse {
  const lang = langOf(req)
  let steps = fallbackSteps(req.posture, lang, req.firstFixed)
  if (req.doneSteps?.length) {
    const done = new Set(req.doneSteps)
    const left = steps.filter(s => !done.has(s.text))
    const n = Math.max(1, 5 - req.doneSteps.length)
    steps = (left.length ? left : UPRIGHT[lang].slice(-1)).slice(0, n)
  }
  return { title: title(req.task, lang), why: WHY[lang], lang, steps, source: 'fallback', ms: 0 }
}

export function fallbackFirst(req: StepsRequest): FirstResponse {
  const lang = langOf(req)
  return {
    title: title(req.task, lang),
    why: WHY[lang],
    lang,
    first: fallbackSteps(req.posture, lang)[0],
    source: 'fallback',
    ms: 0,
  }
}
