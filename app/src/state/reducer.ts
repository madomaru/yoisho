// Pure state machine: reduce(state, action) → { state, effects }.
// Screens and transitions follow the screen spec (01–15, 03 abolished) and
// docs/interfaces.md §4. Effects are data; main.ts executes them.
import type { Lang, Step, StepsRequest } from '../shared/types'
import { CELEBRATION, fadeTicks } from './celebration'
import { shouldIgnoreTap } from './imuPort'
import {
  COUNTDOWN_DELAY_MS,
  COUNTDOWN_STEP_MS,
  NOT_YET_MS,
  ICON_FRAME_MS,
  SITUP_WAIT,
  onSitUpStep,
  startsLying,
} from './stepOne'
import type { Action, Effect, ListenPurpose, Plan, Result, Screen, State } from './types'
import { DEFAULT_SETTINGS } from './types'

export const TOTAL_STEPS = 5
export const FRAME_MS = 250
export const FRAMES = 6
export const ROLLING_MS = 3000
export const UNDONE_MS = 1000
export const BYE_MS = 1500
export const BLANK_MS = 60_000

export function initialState(uiLang: Lang = 'en', settings = DEFAULT_SETTINGS): State {
  return {
    screen: 'idle',
    uiLang,
    settings,
    posture: 'unknown',
    task: '',
    plan: null,
    restPending: false,
    index: 0,
    mode: 'normal',
    smallerIdx: 0,
    showWhy: false,
    nudged: false,
    listen: null,
    thinkingFor: 'first',
    frame: 0,
    req: 0,
    timers: {},
    tick: 0,
    byeReturn: 'idle',
    flow: 'parallel',
    sitUp: SITUP_WAIT,
    iconFrame: 0,
    fadeIn: null,
  }
}

/** F-14: nudge after 2 × estSec, clamped 60–600 s; unknown estimate → 300 s. */
export function nudgeMs(step: Step | undefined): number {
  const est = step?.estSec
  if (!est || !Number.isFinite(est) || est <= 0) return 300_000
  return Math.max(60, Math.min(600, 2 * est)) * 1000
}

export function detectLang(text: string): Lang {
  return /[぀-ヿ㐀-鿿]/.test(text) ? 'ja' : 'en'
}

/** Screens where every input is ignored (F-11: celebration tap-lock). */
export function isLocked(s: State): boolean {
  return s.screen === 'celebrate' || s.screen === 'niceYoisho' || s.screen === 'rolling'
}

// ---- helpers (mutate the draft `s`, push to `fx`) -------------------------

type Ctx = { s: State; fx: Effect[] }

function arm(c: Ctx, key: string, ms: number) {
  c.s.tick += 1
  c.s.timers = { ...c.s.timers, [key]: c.s.tick }
  c.fx.push({ type: 'timer', key, token: c.s.tick, ms })
}

function disarm(c: Ctx, key: string) {
  if (!(key in c.s.timers)) return
  const t = { ...c.s.timers }
  delete t[key]
  c.s.timers = t
}

function armNudge(c: Ctx) {
  const s = c.s
  // The sit-up step has its own "Not yet?" path (F-21) instead of the nudge.
  if (s.settings.nudge === 'auto' && !s.nudged && s.screen === 'step' && !onSitUpStep(s))
    arm(c, 'nudge', nudgeMs(s.plan?.steps[s.index]))
  else disarm(c, 'nudge')
}

function stopSitUp(c: Ctx) {
  for (const k of ['cd', 'notYet', 'icon']) disarm(c, k)
  c.s.sitUp = SITUP_WAIT
}

/** Enter (or re-enter) 04: wait 2 s, then count down. */
function startSitUp(c: Ctx) {
  c.s.sitUp = SITUP_WAIT
  c.s.iconFrame = 0
  disarm(c, 'notYet')
  arm(c, 'cd', COUNTDOWN_DELAY_MS)
}

/** Screens whose icon animates (F-20: 2 frames, one per ~0.5 s). */
export function iconAnimates(s: State): boolean {
  if (s.screen === 'listening' || s.screen === 'thinking') return true
  return onSitUpStep(s) && s.sitUp.phase === 'wait'
}

/** Keep the 'icon' timer armed exactly while the current screen animates. */
function syncIconTimer(c: Ctx) {
  const on = iconAnimates(c.s)
  if (on && !('icon' in c.s.timers)) arm(c, 'icon', ICON_FRAME_MS)
  else if (!on) disarm(c, 'icon')
}

function postureForApi(s: State) {
  return s.settings.autoSitUp ? s.posture : 'unknown'
}

function langForApi(_s: State, spoken: Lang | null): StepsRequest['lang'] {
  if (spoken) return spoken
  return 'auto'
}

function toStep(c: Ctx, index: number, opts: { showWhy?: boolean } = {}) {
  const s = c.s
  s.index = index
  s.screen = 'step'
  s.mode = 'normal'
  s.smallerIdx = 0
  s.nudged = false
  s.showWhy = !!opts.showWhy
  s.fadeIn = null
  disarm(c, 'fade')
  if (onSitUpStep(s)) startSitUp(c)
  else stopSitUp(c)
  armNudge(c)
}

/** Show the next step under the fading DONE overlay (F-05 crossfade). */
function toStepWithFade(c: Ctx, label: 'done' | 'nice') {
  const s = c.s
  const frame = s.frame
  toStep(c, s.index)
  if (CELEBRATION.CROSSFADE_STEP_MS <= 0) return
  s.fadeIn = { tick: 0, frame, label }
  arm(c, 'fade', CELEBRATION.CROSSFADE_STEP_MS)
}

/** After a celebration (or a plan arriving), show whatever comes next. */
function goNext(c: Ctx) {
  const s = c.s
  const plan = s.plan
  if (plan && plan.steps[s.index]) return toStep(c, s.index)
  if (s.restPending) {
    s.screen = 'thinking'
    s.thinkingFor = s.index === 0 ? 'first' : 'next'
    return
  }
  toOneMore(c)
}

function toOneMore(c: Ctx) {
  c.s.screen = 'oneMore'
  disarm(c, 'nudge')
  arm(c, 'blank', BLANK_MS)
}

function startListening(c: Ctx, purpose: ListenPurpose) {
  const s = c.s
  s.listen = { purpose, partial: '', sending: false, returnTo: s.screen === 'listening' ? 'idle' : s.screen }
  s.screen = 'listening'
  disarm(c, 'nudge')
  disarm(c, 'blank')
  c.fx.push({ type: 'startMic' })
}

function toBye(c: Ctx) {
  const s = c.s
  if (s.screen === 'listening') {
    c.fx.push({ type: 'cancelMic' })
    s.byeReturn = s.listen?.returnTo ?? 'idle'
    s.listen = null
  } else {
    s.byeReturn = s.screen === 'thinking' ? 'thinking' : s.screen
  }
  s.screen = 'bye'
  arm(c, 'bye', BYE_MS)
}

/** A finished utterance or typed text. */
function submitText(c: Ctx, text: string, spoken: Lang | null, purpose: ListenPurpose) {
  const s = c.s
  const t = text.trim()
  if (!t) {
    s.screen = 'didntHear'
    return
  }
  const lang = spoken ?? detectLang(t)

  if (purpose === 'extra' && s.plan) {
    // F-07: rebuild the not-yet-done steps with the correction.
    s.req += 1
    s.restPending = true
    s.extraFrom = s.index
    c.fx.push({
      type: 'callRest',
      req: s.req,
      purpose: 'extra',
      body: {
        part: 'rest',
        task: s.task,
        posture: postureForApi(s),
        lang: langForApi(s, lang),
        extra: t,
        doneSteps: s.plan.steps.slice(0, s.index).map(x => x.text),
      },
    })
    toStep(c, s.index)
    return
  }

  if (purpose === 'oneMore' && s.plan) {
    requestOneMore(c, t)
    return
  }

  // New task.
  s.task = t
  s.req += 1
  s.index = 0
  s.restPending = true
  disarm(c, 'blank')
  stopSitUp(c)
  s.plan = null
  s.screen = 'thinking'
  s.thinkingFor = 'first'
  if (startsLying(s)) {
    // F-10: lying → first only; rest follows once we know step 1 (FIRST_READY).
    s.flow = 'lying'
    c.fx.push({ type: 'callFirst', req: s.req, body: { part: 'first', task: t, posture: 'lying', lang: langForApi(s, lang) } })
  } else {
    s.flow = 'parallel'
    const base = { task: t, posture: postureForApi(s), lang: langForApi(s, lang) }
    c.fx.push({ type: 'callFirst', req: s.req, body: { part: 'first', ...base } })
    c.fx.push({ type: 'callRest', req: s.req, purpose: 'plan', body: { part: 'rest', ...base } })
  }
}

function requestOneMore(c: Ctx, extra?: string) {
  const s = c.s
  if (!s.plan) return
  s.req += 1
  s.restPending = true
  s.screen = 'thinking'
  s.thinkingFor = 'oneMore'
  disarm(c, 'blank')
  c.fx.push({
    type: 'callRest',
    req: s.req,
    purpose: 'oneMore',
    body: {
      part: 'rest',
      task: s.task,
      posture: postureForApi(s),
      lang: s.plan.lang,
      doneSteps: s.plan.steps.map(x => x.text),
      ...(extra ? { extra } : {}),
    },
  })
}

function completeStep(c: Ctx) {
  const s = c.s
  if (!s.plan) return
  disarm(c, 'nudge')
  disarm(c, 'undone')
  disarm(c, 'fade')
  stopSitUp(c)
  s.fadeIn = null
  s.index += 1
  s.mode = 'normal'
  s.smallerIdx = 0
  s.frame = 0
  if (s.index === TOTAL_STEPS && s.plan.steps.length === TOTAL_STEPS && !s.restPending) {
    s.screen = 'rolling'
    arm(c, 'anim', FRAME_MS)
    arm(c, 'rollEnd', ROLLING_MS)
  } else {
    // F-05: "DONE only" for DONE_HOLD_MS (taps ignored), then crossfade.
    s.screen = 'celebrate'
    arm(c, 'anim', FRAME_MS)
    arm(c, 'hold', CELEBRATION.DONE_HOLD_MS)
  }
}

// ---- input per screen -----------------------------------------------------

function onTap(c: Ctx) {
  const s = c.s
  switch (s.screen) {
    case 'listening':
      if (s.listen && !s.listen.sending) {
        s.listen = { ...s.listen, sending: true }
        c.fx.push({ type: 'finishMic' })
      }
      return
    case 'step': {
      if (onSitUpStep(s)) {
        // F-21: "Not yet?" → a tap counts again (the one exception to F-12).
        if (s.sitUp.phase === 'notYet') {
          s.sitUp = { phase: 'count', n: 3 }
          arm(c, 'cd', COUNTDOWN_STEP_MS)
          return
        }
        if (shouldIgnoreTap(s.posture, s.settings.autoSitUp)) return // F-12
      }
      const step = s.plan?.steps[s.index]
      if (!step) return
      if (s.mode === 'smaller' && s.smallerIdx < step.smaller.length - 1) {
        s.smallerIdx += 1
        armNudge(c)
        return
      }
      completeStep(c)
      return
    }
    case 'oneMore':
      requestOneMore(c)
      return
    case 'didntHear':
      if (s.plan && s.index < s.plan.steps.length) toStep(c, s.index)
      return
    case 'blank':
      toOneMore(c)
      return
    default:
      return
  }
}

function onSwipeDown(c: Ctx) {
  const s = c.s
  if (s.screen === 'listening') {
    // F-01 revised: swipe down cancels listening.
    c.fx.push({ type: 'cancelMic' })
    const back = s.listen?.returnTo ?? 'idle'
    s.listen = null
    if (back === 'step' && s.plan?.steps[s.index]) toStep(c, s.index)
    else if (back === 'oneMore') toOneMore(c)
    else s.screen = back === 'didntHear' || back === 'blank' ? 'idle' : back
    return
  }
  if (s.screen !== 'step') return
  // N-04: if the IMU never reports the sit-up (untuned axis, bad data), a
  // deliberate swipe down completes "Sit up" so the user is never stuck.
  if (onSitUpStep(s)) return completeStep(c)
  const step = s.plan?.steps[s.index]
  if (!step || step.smaller.length === 0) return
  if (s.mode !== 'smaller') {
    s.mode = 'smaller'
    s.smallerIdx = 0
    disarm(c, 'undone')
  }
  armNudge(c)
}

function onSwipeUp(c: Ctx) {
  const s = c.s
  if (s.screen !== 'step' && s.screen !== 'oneMore') return
  if (!s.plan || s.index === 0) return
  disarm(c, 'blank')
  toStep(c, s.index - 1)
  s.mode = 'undone'
  arm(c, 'undone', UNDONE_MS)
}

function onHold(c: Ctx) {
  const s = c.s
  switch (s.screen) {
    case 'idle':
    case 'didntHear':
    case 'blank':
      return startListening(c, s.plan && s.screen === 'didntHear' && s.index < s.plan.steps.length ? 'extra' : 'task')
    case 'step':
      return startListening(c, 'extra')
    case 'oneMore':
      return startListening(c, 'oneMore')
    default:
      return
  }
}

function onTick(c: Ctx, key: string, token: number) {
  const s = c.s
  if (s.timers[key] !== token) return
  disarm(c, key)
  switch (key) {
    case 'anim':
      if (s.frame + 1 < FRAMES) {
        s.frame += 1
        arm(c, 'anim', FRAME_MS)
        return
      }
      if (s.screen === 'niceYoisho') afterCelebration(c, 'nice')
      // celebrate: the 'hold' timer ends it; rolling: hold the last frame until rollEnd (no repeat)
      return
    case 'hold':
      if (s.screen === 'celebrate') {
        disarm(c, 'anim')
        afterCelebration(c, 'done')
      }
      return
    case 'fade':
      if (s.fadeIn) {
        const tick = s.fadeIn.tick + 1
        if (tick > fadeTicks()) s.fadeIn = null
        else {
          s.fadeIn = { ...s.fadeIn, tick }
          arm(c, 'fade', CELEBRATION.CROSSFADE_STEP_MS)
        }
      }
      return
    case 'cd':
      if (!onSitUpStep(s)) return
      if (s.sitUp.phase === 'wait') {
        s.sitUp = { phase: 'count', n: 3 }
        arm(c, 'cd', COUNTDOWN_STEP_MS)
      } else if (s.sitUp.phase === 'count' && s.sitUp.n > 1) {
        s.sitUp = { phase: 'count', n: s.sitUp.n - 1 }
        arm(c, 'cd', COUNTDOWN_STEP_MS)
      } else if (s.sitUp.phase === 'count') {
        s.sitUp = { phase: 'go', n: 0 }
        arm(c, 'notYet', NOT_YET_MS)
      }
      return
    case 'notYet':
      if (onSitUpStep(s) && s.sitUp.phase === 'go') {
        s.sitUp = { phase: 'notYet', n: 0 }
      }
      return
    case 'icon':
      if (iconAnimates(s)) s.iconFrame = s.iconFrame ? 0 : 1 // re-armed by syncIconTimer
      return
    case 'rollEnd':
      if (s.screen === 'rolling') toOneMore(c)
      return
    case 'undone':
      if (s.screen === 'step' && s.mode === 'undone') s.mode = 'normal'
      return
    case 'nudge':
      if (s.screen === 'step' && !s.nudged) {
        s.mode = 'nudge'
        s.nudged = true
      }
      return
    case 'blank':
      if (s.screen === 'oneMore') s.screen = 'blank'
      return
    case 'bye':
      if (s.screen === 'bye') {
        c.fx.push({ type: 'exitDialog' })
        // If the user cancels the system dialog, they land back where they were.
        const back: Screen = s.byeReturn
        if (back === 'celebrate' || back === 'niceYoisho' || back === 'rolling' || back === 'bye') goNext(c)
        else if (back === 'step' && s.plan?.steps[s.index]) toStep(c, s.index)
        else if (back === 'listening') s.screen = 'idle'
        else if (back === 'thinking') goNext(c) // replies may have landed during bye
        else if (back === 'oneMore') toOneMore(c) // re-arm the blank timer
        else s.screen = back
      }
      return
  }
}

/** End of 07 / 05: crossfade into the next step if there is one, else cut. */
function afterCelebration(c: Ctx, label: 'done' | 'nice') {
  const s = c.s
  if (s.plan?.steps[s.index]) toStepWithFade(c, label)
  else goNext(c)
}

function mergePlan(c: Ctx, purpose: 'plan' | 'extra' | 'oneMore', res: Plan) {
  const s = c.s
  const old = s.plan
  if (purpose === 'oneMore' && old) {
    const add = res.steps.slice(0, 1)
    s.plan = { ...old, steps: [...old.steps, ...add] }
    if (s.screen === 'thinking') {
      if (add.length) toStep(c, old.steps.length)
      else toOneMore(c)
    }
    return
  }
  if (purpose === 'extra' && old) {
    // Keep exactly the steps that were "done" when the request was sent; the
    // user may have tapped further meanwhile, so the index is clamped below.
    const from = Math.min(s.extraFrom ?? s.index, old.steps.length)
    const kept = old.steps.slice(0, from)
    s.plan = { ...old, steps: [...kept, ...res.steps].slice(0, Math.max(TOTAL_STEPS, kept.length + 1)) }
    s.extraFrom = undefined
    if (s.screen === 'step' && s.index > from) toStep(c, Math.min(from, s.plan.steps.length - 1))
    if (s.screen === 'step') s.mode = 'normal'
    else if (s.screen === 'thinking') goNext(c)
    return
  }
  // purpose 'plan'
  if (!old) {
    s.plan = res
  } else if (old.sitUpFirst) {
    s.plan = { ...res, sitUpFirst: true, steps: [old.steps[0], ...res.steps.slice(1)] }
  } else if (old.source === 'fallback' && res.source !== 'fallback') {
    // 'first' timed out (fixed fallback step 1) and the AI plan arrived: take it
    // wholesale; keep step 1 only if the user has already moved past it.
    s.plan = s.index === 0 ? res : { ...res, steps: [old.steps[0], ...res.steps.slice(1)] }
  } else {
    // First step came from part:'first' — keep its text, take smaller parts from rest.
    const first = {
      text: old.steps[0].text,
      smaller: res.steps[0]?.smaller ?? old.steps[0].smaller,
      estSec: old.steps[0].estSec || res.steps[0]?.estSec || 0,
    }
    s.plan = { ...res, title: old.title || res.title, why: old.why || res.why, steps: [first, ...res.steps.slice(1)] }
  }
  if (s.screen === 'thinking') {
    const firstShow = s.index === 0
    goNext(c)
    if (firstShow && (s.screen as string) === 'step') s.showWhy = true
  }
}

// ---- reducer --------------------------------------------------------------

export function reduce(state: State, action: Action): Result {
  const c: Ctx = { s: { ...state }, fx: [] }
  const s = c.s
  const locked = isLocked(state)

  switch (action.type) {
    case 'TAP':
      if (!locked) onTap(c)
      break
    case 'DOUBLE_TAP':
      if (s.screen !== 'bye') toBye(c) // exit always works (also during the celebration lock)
      break
    case 'HOLD_START':
      if (!locked) onHold(c)
      break
    case 'HOLD_END':
      break // F-01 revised: release does nothing, keep recording.
    case 'SWIPE_UP':
      if (!locked) onSwipeUp(c)
      break
    case 'SWIPE_DOWN':
      if (!locked) onSwipeDown(c)
      break
    case 'TICK':
      onTick(c, action.key, action.token)
      break
    case 'TRANSCRIPT_PARTIAL':
      if (s.screen === 'listening' && s.listen && !s.listen.sending) s.listen = { ...s.listen, partial: action.text }
      break
    case 'TRANSCRIPT_FINAL': {
      if (s.screen !== 'listening' || !s.listen) break
      const purpose = s.listen.purpose
      s.listen = null
      submitText(c, action.text, action.lang, purpose)
      break
    }
    case 'TEXT_SUBMIT': {
      // Phone text input (F-01 fallback). Works from any screen.
      if (s.screen === 'listening') c.fx.push({ type: 'cancelMic' })
      const purpose = s.screen === 'listening' ? s.listen?.purpose ?? 'task' : 'task'
      s.listen = null
      for (const k of ['anim', 'hold', 'fade', 'rollEnd', 'undone', 'blank', 'bye', 'cd', 'notYet', 'icon']) disarm(c, k)
      s.fadeIn = null
      submitText(c, action.text, null, purpose)
      break
    }
    case 'FIRST_READY': {
      if (action.req !== s.req || s.plan) break
      const r = action.res
      const sitUpFirst = s.flow === 'lying' && r.needsUp
      s.plan = { title: r.title, why: r.why, lang: r.lang, steps: [r.first], source: r.source, sitUpFirst }
      if (s.flow === 'lying') {
        // F-10: now that step 1 is known, ask for steps 2–5 (sequential).
        c.fx.push({
          type: 'callRest',
          req: s.req,
          purpose: 'plan',
          body: { part: 'rest', task: s.task, posture: 'lying', lang: r.lang, firstFixed: r.first.text },
        })
      }
      if (s.screen === 'thinking') toStep(c, 0, { showWhy: true })
      break
    }
    case 'PLAN_READY': {
      if (action.req !== s.req) break
      s.restPending = false
      const r = action.res
      mergePlan(c, action.purpose, {
        title: r.title,
        why: r.why,
        lang: r.lang,
        steps: r.steps,
        source: r.source,
        sitUpFirst: false,
      })
      break
    }
    case 'SAT_UP':
      if (onSitUpStep(s) && s.settings.autoSitUp) {
        disarm(c, 'nudge')
        stopSitUp(c)
        s.index = 1
        s.frame = 0
        s.mode = 'normal'
        s.screen = 'niceYoisho'
        arm(c, 'anim', FRAME_MS)
      }
      break
    case 'POSTURE':
      s.posture = action.posture
      break
    case 'SETTINGS':
      s.settings = action.settings
      s.uiLang = action.uiLang
      if (s.screen === 'step') armNudge(c)
      break
    case 'FOREGROUND':
      c.fx.push({ type: 'rerender' })
      break
    case 'BACKGROUND':
      break
    case 'EXIT':
      c.fx.push({ type: 'cleanup' })
      break
    case 'RESTORED':
      return restoreFixup(s)
  }
  syncIconTimer(c)
  return { state: s, effects: c.fx }
}

/**
 * After a background → headless WebView migration the mic is gone and timers
 * were not carried over. Bring the snapshot into a consistent screen and
 * re-arm the timers it needs.
 */
export function restoreFixup(snap: State): Result {
  const c: Ctx = { s: { ...snap, timers: {} }, fx: [{ type: 'rerender' }] }
  const s = c.s
  switch (s.screen) {
    case 'listening':
      s.listen = null
      if (s.plan && s.plan.steps[s.index]) toStep(c, s.index)
      else s.screen = 'idle'
      break
    case 'celebrate':
    case 'niceYoisho':
      s.fadeIn = null
      goNext(c)
      break
    case 'rolling':
    case 'oneMore':
      toOneMore(c)
      break
    case 'bye':
      s.screen = 'idle'
      break
    case 'thinking':
      if (s.restPending && s.task) {
        // The in-flight request died with the old WebView: ask again.
        s.restPending = false
        if (s.thinkingFor === 'oneMore') requestOneMore(c)
        else {
          const task = s.task
          s.plan = s.index === 0 ? null : s.plan
          if (s.index === 0) submitText(c, task, null, 'task')
          else {
            s.restPending = true
            s.req += 1
            c.fx.push({
              type: 'callRest',
              req: s.req,
              purpose: 'plan',
              body: { part: 'rest', task, posture: postureForApi(s), lang: s.plan?.lang ?? 'auto' },
            })
          }
        }
      } else goNext(c)
      break
    case 'step':
      if (s.mode === 'undone') s.mode = 'normal'
      s.fadeIn = null
      if (s.restPending) {
        s.req += 1
        const lying = s.flow === 'lying'
        c.fx.push({
          type: 'callRest',
          req: s.req,
          purpose: 'plan',
          body: {
            part: 'rest',
            task: s.task,
            posture: lying ? 'lying' : postureForApi(s),
            lang: s.plan?.lang ?? 'auto',
            ...(lying && s.plan ? { firstFixed: s.plan.steps[0].text } : {}),
          },
        })
      }
      if (onSitUpStep(s)) startSitUp(c)
      armNudge(c)
      break
    default:
      break
  }
  syncIconTimer(c)
  return { state: s, effects: c.fx }
}
