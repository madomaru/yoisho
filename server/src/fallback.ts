// Fixed 5 steps per posture & language (N-04) and the canned "mock" plan used when no API key is set.
import { clip, CLIP_LIMITS } from './limits.ts'
import type { Lang, Posture, Step, StepPlan } from './types.ts'

export const SIT_UP: Record<Lang, string> = { en: 'Sit up', ja: '起き上がる' }

/** Rough default duration for canned steps (F-14). */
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

export function fixedSteps(posture: Posture, lang: Lang): Step[] {
  const p = posture === 'lying' ? 'lying' : 'upright'
  return FIXED[lang][p].map((x) => ({ text: x.text, smaller: [...x.smaller], estSec: x.estSec }))
}

export function fallbackTitle(task: string, lang: Lang): string {
  const t = task.trim()
  if (!t) return lang === 'ja' ? '今やること' : 'Your task'
  // Strip "I need to / I have to / I should" etc. for a nicer heading.
  const cleaned =
    lang === 'en'
      ? t.replace(/^(i\s+(really\s+)?(need|have|want|should|must|gotta|ought)\s+(to\s+)?|i'?ll\s+|let'?s\s+)/i, '')
      : t.replace(/(しないと|しなきゃ|しなければ|したい|する)[。！!]*$/, '')
  const cap = lang === 'en' ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : cleaned
  return clip(cap, CLIP_LIMITS[lang].title, lang)
}

export function fallbackPlan(task: string, posture: Posture, lang: Lang, source: 'fallback' | 'mock' = 'fallback'): StepPlan {
  return {
    title: fallbackTitle(task, lang),
    why: lang === 'ja' ? 'まず体を動かすだけ' : 'Just get your body moving',
    lang,
    steps: fixedSteps(posture, lang),
    source,
  }
}

// ---- Mock (no key): a realistic plan so the whole app is usable offline. ----

const MOCK_TRIP: Record<Lang, Record<'lying' | 'upright', { title: string; why: string; steps: Step[] }>> = {
  en: {
    lying: {
      title: 'Pack for the trip',
      why: 'So tomorrow morning is calm',
      steps: [
        s('Sit up'),
        s('Stand up', 'Put both feet down', 'Push up with your legs'),
        s('Walk to the closet', 'Turn toward the hallway', 'Take the first steps'),
        s('Pull out your suitcase', 'Grab the handle', 'Lay it on the floor'),
        s('Open it on the floor', 'Unzip it', 'Flip the lid open'),
      ],
    },
    upright: {
      title: 'Pack for the trip',
      why: 'So tomorrow morning is calm',
      steps: [
        s('Put your phone face down', 'Lock the screen', 'Set it on the table'),
        s('Stand up', 'Lean forward', 'Push up with your legs'),
        s('Walk to the closet', 'Turn toward the hallway', 'Take the first steps'),
        s('Pull out your suitcase', 'Grab the handle', 'Lay it on the floor'),
        s('Open it on the floor', 'Unzip it', 'Flip the lid open'),
      ],
    },
  },
  ja: {
    lying: {
      title: '出張の荷造り',
      why: '明日の朝を楽にする',
      steps: [
        s('起き上がる'),
        s('立ち上がる', '両足を床につける', '足で押して立つ'),
        s('クローゼットへ歩く', '廊下の方を向く', '数歩あるく'),
        s('スーツケースを出す', '取っ手をつかむ', '床に寝かせる'),
        s('床で開く', 'ファスナーを開ける', 'ふたを開ける'),
      ],
    },
    upright: {
      title: '出張の荷造り',
      why: '明日の朝を楽にする',
      steps: [
        s('スマホを伏せて置く', '画面を消す', '机に置く'),
        s('立ち上がる', '前にかがむ', '足で押して立つ'),
        s('クローゼットへ歩く', '廊下の方を向く', '数歩あるく'),
        s('スーツケースを出す', '取っ手をつかむ', '床に寝かせる'),
        s('床で開く', 'ファスナーを開ける', 'ふたを開ける'),
      ],
    },
  },
}

export function mockPlan(task: string, posture: Posture, lang: Lang): StepPlan {
  const isTrip = /pack|trip|suitcase|travel|荷造り|出張|旅行|スーツケース/i.test(task)
  if (!isTrip) return fallbackPlan(task, posture, lang, 'mock')
  const m = MOCK_TRIP[lang][posture === 'lying' ? 'lying' : 'upright']
  return { title: m.title, why: m.why, lang, steps: m.steps.map((x) => ({ ...x, smaller: [...x.smaller] })), source: 'mock' }
}

export const MOCK_TRANSCRIPT: Record<Lang, string> = {
  en: 'I need to pack for my business trip tomorrow',
  ja: '明日の出張の荷造りをしないと',
}
