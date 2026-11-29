// view(state) → Scene: what the glasses should show. Pure; the renderer diffs scenes.
import { SIT_UP_HINT } from '../shared/fixedSteps'
import { onSitUpStep } from '../state/stepOne'
import type { State } from '../state/types'
import { TOTAL_STEPS } from '../state/reducer'
import { box, innerWidth, type LayoutId } from './layouts'
import { fitLine, tailLines } from './measure'
import { S } from './strings'
import { labelLine, twinkleFrame, twinkleSplit } from './twinkle'

export interface Text {
  content: string
  /** Brightness 0–4. */
  color: number
}

export interface Scene {
  layout: LayoutId
  texts: Record<string, Text>
}

// Default brightness (interfaces §5): header/hint dim, progress mid, step full.
export const B = { header: 2, progress: 3, step: 4, sub: 3, hint: 2, body: 4, fx: 3, fxMax: 4 }

const t = (content: string, color: number): Text => ({ content: content || ' ', color })

export function progressText(current: number, total: number): string {
  const n = Math.max(total, TOTAL_STEPS)
  const filled = Math.min(current, n)
  return '■'.repeat(filled) + '□'.repeat(n - filled) + `  ${filled}/${n}`
}

function header(s: State, layout: LayoutId): Text {
  const title = s.plan?.title || (s.screen !== 'idle' && s.task) || S(s.uiLang).brand
  const showBrand = s.screen === 'idle' || s.screen === 'didntHear' || s.screen === 'blank' || !s.task
  return t(fitLine(showBrand ? S(s.uiLang).brand : title, innerWidth(box(layout, 'header'))), B.header)
}

function plain(s: State, body: string, hint: string, opts: { progress?: boolean } = {}): Scene {
  const total = s.plan?.steps.length ?? TOTAL_STEPS
  return {
    layout: 'plain',
    texts: {
      header: header(s, 'plain'),
      progress: t(opts.progress && s.plan ? progressText(s.index, total) : ' ', B.progress),
      body: t(body, B.body),
      hint: t(hint, B.hint),
    },
  }
}

function stepScene(s: State): Scene {
  const L = S(s.uiLang)
  const plan = s.plan!
  const step = plan.steps[s.index]
  const SL = S(plan.lang)
  const layout: LayoutId = s.mode === 'nudge' ? 'stepNudge' : 'step'
  const width = innerWidth(box(layout, 'step'))
  const why = plan.why ? SL.why + plan.why : ''

  let text = step.text
  let sub = ''
  let hint = L.hintStep

  if (onSitUpStep(s)) {
    // 04: step 1 while lying (isolated: see state/stepOne.ts)
    sub = SIT_UP_HINT[plan.lang] + (s.showWhy && why ? '\n' + why : '')
    hint = L.hintSitUp
  } else if (s.mode === 'smaller' && step.smaller.length) {
    text = step.smaller[s.smallerIdx] ?? step.text
    sub = L.smaller(s.smallerIdx + 1, step.smaller.length)
  } else if (s.mode === 'undone') {
    sub = L.undone
  } else if (s.mode === 'nudge') {
    text = '▶ ' + text
    sub = why
  } else if (s.showWhy) {
    sub = why
  }

  return {
    layout,
    texts: {
      header: header(s, layout),
      progress: t(progressText(s.index + 1, plan.steps.length), B.progress),
      step: t(fitLine(text, width), B.step),
      sub: t(sub.split('\n').map(l => fitLine(l, innerWidth(box(layout, 'sub')))).join('\n'), B.sub),
      hint: t(hint, B.hint),
    },
  }
}

export function view(s: State): Scene {
  const L = S(s.uiLang)
  const bodyW = innerWidth(box('plain', 'body'))
  switch (s.screen) {
    case 'idle':
      return plain(s, ' ', L.hintIdle)
    case 'listening': {
      const p = s.listen?.partial?.trim()
      const body = p ? tailLines(p, bodyW, 6) : L.listening
      return plain(s, body, s.listen?.sending ? L.hintSending : L.hintListening)
    }
    case 'thinking': {
      const msg = s.thinkingFor === 'first' ? L.thinkingFirst : s.thinkingFor === 'next' ? L.thinkingNext : L.thinkingOneMore
      return plain(s, `${msg}\n${L.dots}`, L.hintThinking, { progress: s.thinkingFor === 'next' })
    }
    case 'step':
      if (!s.plan?.steps[s.index]) return plain(s, L.thinkingNext, L.hintThinking)
      return stepScene(s)
    case 'niceYoisho':
      return { layout: 'twinkle', texts: { fx: t(twinkleFrame(s.frame, L.nice), B.fx) } }
    case 'celebrate':
      return { layout: 'twinkle', texts: { fx: t(twinkleFrame(s.frame, L.done), B.fx) } }
    case 'rolling': {
      const { left, right } = twinkleSplit(s.frame)
      return {
        layout: 'twinkleFull',
        texts: { fxL: t(left, B.fxMax), fxR: t(right, B.fxMax), label: t(labelLine(L.rolling), B.fxMax) },
      }
    }
    case 'oneMore':
      return plain(s, L.oneMore, L.hintOneMore, { progress: true })
    case 'didntHear':
      return plain(s, L.didntHear, L.hintIdle)
    case 'bye':
      return plain(s, L.bye, ' ')
    case 'blank':
      return { layout: 'plain', texts: { header: t(' ', 0), progress: t(' ', 0), body: t(' ', 0), hint: t(' ', 0) } }
  }
}
