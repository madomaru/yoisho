// Wiring: bridge events → actions (interfaces §4), IMU → SAT_UP / POSTURE,
// effects → bridge / audio / api / timers, state → glasses scene + phone page.
import {
  AudioInputSource,
  OsEventTypeList,
  waitForEvenAppBridge,
  type EvenAppBridge,
  type EvenHubEvent,
} from '@evenrealities/even_hub_sdk'
import { fetchFirst, fetchRest } from './api/steps'
import { createTranscriber } from './audio/transcriber'
import type { PostureEvent } from './shared/types'
import { createSitUpDetector, sampleFromEvent, startImu, stopImu } from './state/imuPort'
import { initialState, reduce, restoreFixup } from './state/reducer'
import type { Action, Effect, Settings, State } from './state/types'
import { DEFAULT_SETTINGS } from './state/types'
import { CELEBRATION } from './state/celebration'
import { mountPhone } from './ui/phone'
import { Renderer, SerialQueue } from './ui/renderer'
import { loadSettings, resolveUiLang, saveSettings, type KV } from './ui/settings'
import { view } from './ui/view'

declare global {
  interface Window {
    __getStateSnapshot?: () => string
    __restoreState?: (snapshot: unknown) => void
    __yoisho?: Record<string, unknown>
  }
}

// ---- state + background snapshot (N-09) — registered before anything async --
// SDK 0.0.16 has no setBackgroundState/onBackgroundRestore, so we expose the
// host protocol ourselves: the host calls __getStateSnapshot() before going to
// the background and __restoreState(snapshot) in the headless WebView.
let state: State = initialState(resolveUiLang(DEFAULT_SETTINGS))
let pendingRestore: State | null = null
let ready = false

window.__getStateSnapshot = () => JSON.stringify({ yoisho: state })
window.__restoreState = (snapshot: unknown) => {
  try {
    const obj = typeof snapshot === 'string' ? JSON.parse(snapshot) : snapshot
    const saved = (obj as { yoisho?: State })?.yoisho
    if (!saved || typeof saved !== 'object' || !saved.screen) return
    const merged: State = { ...initialState(saved.uiLang ?? 'en'), ...saved }
    if (ready) apply(restoreFixup(merged))
    else pendingRestore = merged
  } catch (e) {
    console.warn('[yoisho] restore failed', e)
  }
}

const root = document.getElementById('app')!
/** Phone input that arrives before the bridge / glasses page is ready runs once ready. */
const beforeReady: (() => void)[] = []
const whenReady = (fn: () => void) => (ready ? fn() : beforeReady.push(fn))
const phone = mountPhone(root, state.settings, state.uiLang, {
  submit: text => whenReady(() => dispatch({ type: 'TEXT_SUBMIT', text })),
  settings: s => whenReady(() => void changeSettings(s)),
})

const bridge: EvenAppBridge = await waitForEvenAppBridge()
const queue = new SerialQueue()
const renderer = new Renderer(bridge, queue, { log: m => (phone.log(m), console.log('[yoisho]', m)) })
const kv: KV = {
  get: k => queue.run('getLocalStorage', () => bridge.getLocalStorage(k)),
  set: (k, v) => queue.run('setLocalStorage', () => bridge.setLocalStorage(k, v)),
}

// ---- dispatch -------------------------------------------------------------

function dispatch(a: Action) {
  apply(reduce(state, a))
}

function apply(r: { state: State; effects: Effect[] }) {
  const prev = state
  state = r.state
  for (const e of r.effects) runEffect(e)
  void renderer.show(view(state))
  phone.update(state, { imu: imuStatus(), mic: transcriber.active ? `${transcriber.bytes} B` : 'off' })
  if (prev.screen !== state.screen) console.log(`[yoisho] screen=${state.screen} index=${state.index} mode=${state.mode}`)
}

// ---- audio ----------------------------------------------------------------

const transcriber = createTranscriber({
  fetch: (...a) => fetch(...a),
  lang: () => state.settings.lang,
  onPartial: text => dispatch({ type: 'TRANSCRIPT_PARTIAL', text }),
})
let micOn = false
/** Bumped on every start/cancel so a late final transcript from an older listen is dropped. */
let listenGen = 0

function mic(on: boolean) {
  if (micOn === on) return
  micOn = on
  queue.run('audioControl', () => (on ? bridge.audioControl(true, AudioInputSource.Glasses) : bridge.audioControl(false))).catch(e => phone.log(`mic: ${(e as Error).message}`))
}

// ---- effects --------------------------------------------------------------

/** Dev only: artificial /api/steps latency (to see 13 Thinking in the simulator). */
let devApiDelayMs = 0
const devDelay = (mult = 1) => new Promise(r => setTimeout(r, devApiDelayMs * mult))

function runEffect(e: Effect) {
  switch (e.type) {
    case 'startMic':
      listenGen++
      transcriber.start()
      mic(true)
      return
    case 'finishMic': {
      mic(false)
      const gen = listenGen
      void transcriber.finish().then(r => {
        // A newer listen started (or this one was cancelled) while the final
        // upload was in flight: this answer belongs to nobody.
        if (gen !== listenGen) return
        if (!r) phone.log('transcribe: server unreachable')
        dispatch({ type: 'TRANSCRIPT_FINAL', text: r?.text ?? '', lang: r?.lang ?? null })
      })
      return
    }
    case 'cancelMic':
      listenGen++
      mic(false)
      transcriber.cancel()
      return
    case 'callFirst':
      void devDelay()
        .then(() => fetchFirst(e.body))
        .then(res => {
        phone.log(`first: ${res.source} ${res.ms} ms`)
        dispatch({ type: 'FIRST_READY', req: e.req, res })
      })
      return
    case 'callRest':
      void devDelay(2)
        .then(() => fetchRest(e.body))
        .then(res => {
        phone.log(`rest(${e.purpose}): ${res.source} ${res.ms} ms`)
        dispatch({ type: 'PLAN_READY', req: e.req, purpose: e.purpose, res })
      })
      return
    case 'timer':
      setTimeout(() => dispatch({ type: 'TICK', key: e.key, token: e.token }), e.ms)
      return
    case 'exitDialog':
      queue.run('shutDownPageContainer', () => bridge.shutDownPageContainer(1)).catch(() => {})
      return
    case 'cleanup':
      cleanup()
      return
    case 'rerender':
      renderer.invalidate()
      return
  }
}

// ---- IMU ------------------------------------------------------------------

const detector = createSitUpDetector()
let imuOn = false
let lastSampleAt = 0
/** Dev override (simulator has no IMU values): ignore detector posture while set. */
let devPosture = false

function imuStatus() {
  if (!imuOn) return 'off'
  const age = lastSampleAt ? Math.round(performance.now() - lastSampleAt) : -1
  return `${detector.mode() ?? 'detecting'} posture=${detector.posture()} last=${age < 0 ? 'none' : age + 'ms'}${devPosture ? ' (dev)' : ''}`
}

function postureEvents(evts: PostureEvent[]) {
  for (const ev of evts) {
    if (ev.type === 'posture') {
      if (!devPosture) dispatch({ type: 'POSTURE', posture: ev.posture })
    } else if (ev.type === 'satUp') {
      dispatch({ type: 'SAT_UP' })
    }
  }
}

async function imu(on: boolean) {
  if (imuOn === on) return
  imuOn = on
  try {
    await queue.run('imuControl', () => (on ? startImu(bridge) : stopImu(bridge)))
  } catch (e) {
    phone.log(`imu: ${(e as Error).message}`)
  }
  if (!on) {
    detector.reset()
    if (!devPosture) dispatch({ type: 'POSTURE', posture: 'unknown' })
  }
}

setInterval(() => postureEvents(detector.tick(performance.now())), 1000)

// ---- settings -------------------------------------------------------------

async function changeSettings(s: Settings) {
  dispatch({ type: 'SETTINGS', settings: s, uiLang: resolveUiLang(s) })
  void imu(s.autoSitUp)
  await saveSettings(kv, s)
}

// ---- bridge events (interfaces §4) ----------------------------------------

// CLICK_EVENT is 0 and protobuf omits zero values, so a tap arrives with
// eventType undefined. Resolve the default INSIDE the envelope check, or every
// audio frame (no sysEvent) would read as a tap.
function eventTypeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

function onEvent(event: EvenHubEvent) {
  const pcm = event.audioEvent?.audioPcm
  if (pcm && transcriber.active) transcriber.push(pcm)

  const sample = sampleFromEvent(event)
  if (sample) {
    lastSampleAt = performance.now()
    postureEvents(detector.push(sample))
    return
  }

  const sys = eventTypeOf(event.sysEvent)
  const txt = eventTypeOf(event.textEvent)
  const is = (t: OsEventTypeList) => sys === t || txt === t

  if (is(OsEventTypeList.DOUBLE_CLICK_EVENT)) return dispatch({ type: 'DOUBLE_TAP' }) // before CLICK
  if (is(OsEventTypeList.LONG_PRESS_EVENT)) return dispatch({ type: 'HOLD_START' })
  if (is(OsEventTypeList.LONG_PRESS_RELEASE_EVENT)) return dispatch({ type: 'HOLD_END' })
  if (is(OsEventTypeList.SCROLL_TOP_EVENT)) return dispatch({ type: 'SWIPE_UP' })
  if (is(OsEventTypeList.SCROLL_BOTTOM_EVENT)) return dispatch({ type: 'SWIPE_DOWN' })
  if (sys === OsEventTypeList.FOREGROUND_ENTER_EVENT) return dispatch({ type: 'FOREGROUND' })
  if (sys === OsEventTypeList.FOREGROUND_EXIT_EVENT) return dispatch({ type: 'BACKGROUND' })
  if (sys === OsEventTypeList.SYSTEM_EXIT_EVENT || sys === OsEventTypeList.ABNORMAL_EXIT_EVENT) return dispatch({ type: 'EXIT' })
  if (is(OsEventTypeList.CLICK_EVENT) && !event.sysEvent?.imuData) return dispatch({ type: 'TAP' })
}

let cleanedUp = false
function cleanup() {
  if (cleanedUp) return
  cleanedUp = true
  transcriber.cancel()
  void bridge.audioControl(false)
  void stopImu(bridge)
  unsubscribe()
}

// ---- boot -----------------------------------------------------------------

const settings = await loadSettings(kv)
state = initialState(resolveUiLang(settings), settings)
await renderer.show(view(state)) // createStartUpPageContainer (once)
const unsubscribe = bridge.onEvenHubEvent(onEvent)
window.addEventListener('beforeunload', cleanup)
ready = true
if (pendingRestore) apply(restoreFixup(pendingRestore))
else apply({ state, effects: [] })
void imu(settings.autoSitUp)
for (const fn of beforeReady.splice(0)) fn()
console.log('[yoisho] ready')

// ---- dev hooks (simulator: no IMU values, maybe no mic) ---------------------

const dev = {
  dispatch,
  state: () => state,
  satUp() {
    devPosture = true
    dispatch({ type: 'POSTURE', posture: 'upright' })
    dispatch({ type: 'SAT_UP' })
  },
  lieDown() {
    devPosture = true
    dispatch({ type: 'POSTURE', posture: 'lying' })
  },
  upright() {
    devPosture = true
    dispatch({ type: 'POSTURE', posture: 'upright' })
  },
  /** Speak `text`: as a live partial + final if listening, else like the phone text input. */
  say(text: string) {
    if (state.screen === 'listening') {
      transcriber.cancel()
      mic(false)
      dispatch({ type: 'TRANSCRIPT_PARTIAL', text })
      dispatch({ type: 'TRANSCRIPT_FINAL', text, lang: null })
    } else dispatch({ type: 'TEXT_SUBMIT', text })
  },
  /** Fake a live partial (stops the real mic so its partials don't overwrite it). */
  partial(text: string) {
    transcriber.cancel()
    mic(false)
    dispatch({ type: 'TRANSCRIPT_PARTIAL', text })
  },
}
if (import.meta.env.DEV) window.__yoisho = dev

// Simulator automation can't eval JS, so with ?devcmd the app polls a JSON
// command file served by Vite: { "id": n, "cmds": ["hold", "say:pack", "tap", ...] }.
const devcmd = new URLSearchParams(location.search).get('devcmd')
if (import.meta.env.DEV && devcmd) {
  let lastId: unknown = null
  const run = (c: string) => {
    const [name, ...rest] = c.split(':')
    const arg = rest.join(':')
    const map: Record<string, () => void> = {
      tap: () => dispatch({ type: 'TAP' }),
      double: () => dispatch({ type: 'DOUBLE_TAP' }),
      hold: () => dispatch({ type: 'HOLD_START' }),
      release: () => dispatch({ type: 'HOLD_END' }),
      up: () => dispatch({ type: 'SWIPE_UP' }),
      down: () => dispatch({ type: 'SWIPE_DOWN' }),
      say: () => dev.say(arg),
      partial: () => dev.partial(arg),
      satUp: dev.satUp,
      lieDown: dev.lieDown,
      upright: dev.upright,
      settings: () => void changeSettings({ ...state.settings, ...JSON.parse(arg) }),
      nudge: () => state.timers.nudge && dispatch({ type: 'TICK', key: 'nudge', token: state.timers.nudge }),
      blank: () => state.timers.blank && dispatch({ type: 'TICK', key: 'blank', token: state.timers.blank }),
      delay: () => (devApiDelayMs = Number(arg)),
      // e.g. celebration:{"CROSSFADE_LEAD_STEPS":1}
      celebration: () => Object.assign(CELEBRATION, JSON.parse(arg)),
      notYet: () => state.timers.notYet && dispatch({ type: 'TICK', key: 'notYet', token: state.timers.notYet }),
    }
    ;(map[name] ?? (() => console.warn('[yoisho] unknown cmd', c)))()
  }
  setInterval(async () => {
    try {
      const r = await fetch(`${devcmd}?t=${Date.now()}`)
      if (!r.ok) return
      const j = (await r.json()) as { id: unknown; cmds: string[] }
      if (j.id === lastId) return
      const first = lastId === null
      lastId = j.id
      if (first) return // don't replay an old file on load
      for (const c of j.cmds) run(c)
      console.log(`[yoisho] cmd ${String(j.id)} done screen=${state.screen}`)
    } catch {
      /* ignore */
    }
  }, 400)
}
