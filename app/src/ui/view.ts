// view(state) → Scene: what the glasses should show. Pure; the renderer diffs scenes.
// Layouts and icons follow the design canvas (spec2/*.dc.html).
import { SIT_UP_HINT } from '../shared/fixedSteps'
import { fadeInLevel, fadeOutLevel } from '../state/celebration'
import { onSitUpStep } from '../state/stepOne'
import type { State } from '../state/types'
import { TOTAL_STEPS } from '../state/reducer'
import type { IconName } from './icons'
import { box, innerWidth, type LayoutId } from './layouts'
import { fitLine, tailLines } from './measure'
import { S } from './strings'
import { labelLine, twinkleFrame, twinkleSplit } from './twinkle'

export interface Text {
  content: string
  /** Brightness 0–4 (0 = hidden: sent as blank content, never as textColor 0). */
  color: number
}

export interface Img {
  icon: IconName
  frame: number
}

export interface Scene {
  layout: LayoutId
  texts: Record<string, Text>
  images?: Record<string, Img>
}

// Default brightness: header/hint dim, progress/sub mid, step full.
// Device: 3 and 4 look almost the same, so dim texts use 1–2 and only the step uses 4.
export const B = { header: 1, progress: 2, step: 4, sub: 2, hint: 1, body: 4, dim: 2, fx: 4, fxMax: 4 }

const t = (content: string, color: number): Text => ({ content: color > 0 ? content || ' ' : ' ', color })

/** Canvas: ■ = steps done, the number = the step you are on ("■■□□□  3/5"). */
export function progressText(done: number, total: number, current = done + 1): string {
  const n = Math.max(total, TOTAL_STEPS)
  const filled = Math.min(done, n)
  return '■'.repeat(filled) + '□'.repeat(n - filled) + `  ${Math.min(current, n)}/${n}`
}

function headerText(s: State): string {
  const showBrand = s.screen === 'idle' || s.screen === 'didntHear' || s.screen === 'blank' || !s.task
  if (showBrand) return S(s.uiLang).brand
  return s.plan?.title || s.task || S(s.uiLang).brand
}

/** A page with header / progress / one body text / hint (+ optional icon). */
function page(
  s: State,
  layout: LayoutId,
  body: string,
  hint: string,
  opts: { progress?: boolean; icon?: Img; bodyColor?: number; current?: number } = {},
): Scene {
  const total = s.plan?.steps.length ?? TOTAL_STEPS
  const bodyW = innerWidth(box(layout, 'body'))
  return {
    layout,
    texts: {
      header: t(fitLine(headerText(s), innerWidth(box(layout, 'header'))), B.header),
      progress: t(opts.progress && s.plan ? progressText(s.index, total, opts.current) : ' ', B.progress),
      body: t(body.split('\n').map(l => fitLine(l, bodyW)).join('\n'), opts.bodyColor ?? B.body),
      hint: t(hint, B.hint),
    },
    ...(opts.icon ? { images: { icon: opts.icon } } : {}),
  }
}

function idlePage(s: State): Scene {
  const L = S(s.uiLang)
  return {
    layout: 'idle',
    texts: {
      header: t(L.brand, B.header),
      progress: t(' ', B.progress),
      hint: t(L.hintIdle, B.hint),
    },
    images: { icon: { icon: 'micIdle', frame: 0 } },
  }
}

/** 04 / 04b / 04c / 04d: the sit-up step (isolated: see state/stepOne.ts). */
function sitUpScene(s: State): Scene {
  const L = S(s.uiLang)
  const plan = s.plan!
  const SL = S(plan.lang)
  const why = plan.why ? SL.why + plan.why : ''
  const step1 = { progress: true }
  switch (s.sitUp.phase) {
    case 'count':
      return page(s, 'countdown', L.getReady, L.hintCountdown, {
        ...step1,
        bodyColor: B.dim,
        icon: { icon: `digit${s.sitUp.n}` as IconName, frame: 0 },
      })
    case 'go':
      return page(s, 'sitUpGo', L.sitUpBlock, L.hintCountdown, step1)
    case 'notYet':
      return page(s, 'notYet', L.notYet, L.hintNotYet, step1)
    default: {
      const layout: LayoutId = 'sitUp'
      const sub = SIT_UP_HINT[plan.lang] + (s.showWhy && why ? '\n' + why : '')
      return {
        layout,
        texts: {
          header: t(fitLine(headerText(s), innerWidth(box(layout, 'header'))), B.header),
          progress: t(progressText(0, plan.steps.length), B.progress),
          step: t(fitLine(plan.steps[0].text, innerWidth(box(layout, 'step'))), B.step),
          sub: t(sub.split('\n').map(l => fitLine(l, innerWidth(box(layout, 'sub')))).join('\n'), B.sub),
          hint: t(L.hintSitUp, B.hint),
        },
        images: { icon: { icon: 'sitUp', frame: s.iconFrame } },
      }
    }
  }
}

function stepScene(s: State): Scene {
  if (onSitUpStep(s)) return sitUpScene(s)
  const L = S(s.uiLang)
  const plan = s.plan!
  const step = plan.steps[s.index]
  const SL = S(plan.lang)
  const fading = !!s.fadeIn
  const layout: LayoutId = fading ? 'stepFx' : s.mode === 'nudge' ? 'nudge' : 'step'
  const width = innerWidth(box(layout, 'step'))
  const why = plan.why ? SL.why + plan.why : ''

  let text = step.text
  let sub = ''
  if (s.mode === 'smaller' && step.smaller.length) {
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

  // F-05 crossfade: incoming texts rise to their brightness while the DONE overlay fades out.
  const k = s.fadeIn?.tick ?? 0
  const lv = (c: number) => (fading ? Math.min(c, fadeInLevel(k)) : c)
  const subW = innerWidth(box(layout, 'sub'))
  const scene: Scene = {
    layout,
    texts: {
      header: t(fitLine(headerText(s), innerWidth(box(layout, 'header'))), lv(B.header)),
      progress: t(progressText(s.index, plan.steps.length), lv(B.progress)),
      step: t(fitLine(text, width), lv(B.step)),
      sub: t(sub.split('\n').map(l => fitLine(l, subW)).join('\n'), lv(B.sub)),
      hint: t(L.hintStep, lv(B.hint)),
    },
  }
  if (fading) {
    const f = s.fadeIn!
    scene.texts.fx = t(twinkleFrame(f.frame, f.label === 'nice' ? L.nice : L.done), fadeOutLevel(k))
  }
  if (s.mode === 'nudge') scene.images = { icon: { icon: 'clock', frame: 0 } }
  return scene
}

export function view(s: State): Scene {
  const L = S(s.uiLang)
  switch (s.screen) {
    case 'idle':
      return idlePage(s)
    case 'listening': {
      // "Listening..." text removed: the mic (with sound waves) says it.
      const p = s.listen?.partial?.trim() ?? ''
      const body = p ? tailLines(p, innerWidth(box('listening', 'body')), 2) : ' '
      return page(s, 'listening', body, s.listen?.sending ? L.hintSending : L.hintListening, {
        icon: { icon: 'micListening', frame: s.iconFrame },
      })
    }
    case 'thinking':
      // No text explanation: hourglass + small dots.
      return page(s, 'thinking', L.dots, L.hintThinking, {
        progress: s.thinkingFor === 'next',
        bodyColor: B.dim,
        icon: { icon: 'hourglass', frame: s.iconFrame },
      })
    case 'step':
      if (!s.plan?.steps[s.index])
        return page(s, 'thinking', L.dots, L.hintThinking, { bodyColor: B.dim, icon: { icon: 'hourglass', frame: s.iconFrame } })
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
      return page(s, 'plain', L.oneMore, L.hintOneMore, { progress: true, current: s.index })
    case 'didntHear':
      return page(s, 'noHear', L.tryAgain, L.hintIdle, { icon: { icon: 'micX', frame: 0 } })
    case 'bye':
      return page(s, 'plain', L.bye, ' ')
    case 'blank':
      return { layout: 'plain', texts: { header: t(' ', 0), progress: t(' ', 0), body: t(' ', 0), hint: t(' ', 0) } }
  }
}
