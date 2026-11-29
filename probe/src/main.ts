// Yoisho probe: records raw G2 input / IMU / lifecycle events for the device check
// (requirements.md section 15). Every record goes to the Mac dev server (POST /log)
// and lands in probe/logs/<session>.jsonl.
import {
  waitForEvenAppBridge,
  TextContainerProperty,
  CreateStartUpPageContainer,
  RebuildPageContainer,
  TextContainerUpgrade,
  OsEventTypeList,
  ImuReportPace,
} from '@evenrealities/even_hub_sdk'

// ---------- logging ----------
const loadedAt = Date.now()
const instance = Math.random().toString(36).slice(2, 8) // changes when the host reloads the WebView (e.g. headless migration)
const session = new URLSearchParams(location.search).get('session') ?? new Date(loadedAt).toISOString().slice(0, 16).replace(/[-:T]/g, '')
let seq = 0
let buffer: object[] = []

function log(kind: string, data: Record<string, unknown> = {}) {
  const rec = { kind, t: Date.now(), pt: Math.round(performance.now() * 10) / 10, seq: seq++, instance, ...data }
  buffer.push(rec)
  phoneLog(rec)
}

async function flush() {
  if (buffer.length === 0) return
  const records = buffer
  buffer = []
  try {
    const r = await fetch('/log', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ session, records }) })
    if (!r.ok) throw new Error(String(r.status))
  } catch {
    buffer = records.concat(buffer) // retry next tick
  }
}
setInterval(flush, 1000)

// ---------- phone UI ----------
const $ = (id: string) => document.getElementById(id)!
const logEl = $('log')
let mark = 'none'
function phoneLog(rec: Record<string, unknown>) {
  if (rec.kind === 'imu') {
    $('imu').textContent = `x ${fmt(rec.x)}  y ${fmt(rec.y)}  z ${fmt(rec.z)}  (${imuRate.toFixed(1)}/s)`
    return
  }
  const line = document.createElement('div')
  line.textContent = `${new Date(rec.t as number).toLocaleTimeString()} ${rec.kind} ${JSON.stringify(rec).slice(0, 160)}`
  logEl.prepend(line)
  while (logEl.childElementCount > 60) logEl.lastElementChild!.remove()
}
const fmt = (v: unknown) => (typeof v === 'number' ? v.toFixed(3) : String(v))

// ---------- glasses ----------
log('load', { session, ua: navigator.userAgent, visibility: document.visibilityState })
document.addEventListener('visibilitychange', () => log('visibility', { state: document.visibilityState }))
window.addEventListener('pagehide', () => {
  log('pagehide')
  flush()
})

const bridge = await waitForEvenAppBridge()
log('bridge-ready')
bridge.onLaunchSource(source => log('launch-source', { source }))

type Mode = 'main' | 'bright' | 'react'
let mode: Mode = 'main'
let lastEvent = '(none yet)'
let lastImu = '(imu off)'
let imuOn = false
let imuPace = ImuReportPace.P100
let imuCount = 0
let imuRate = 0
let reactCue: { at: number; want: 'tap' | 'swipe' } | null = null
let reactTimer: number | undefined

function mainText() {
  return [
    'YOISHO PROBE',
    `mark: ${mark}`,
    `imu: ${lastImu}`,
    `last: ${lastEvent}`,
    'tap / 2x / swipe / long press',
  ].join('\n')
}

function mainPage() {
  return {
    containerTotalNum: 1,
    textObject: [
      new TextContainerProperty({
        xPosition: 0, yPosition: 0, width: 576, height: 288,
        borderWidth: 0, borderColor: 5, paddingLength: 8,
        containerID: 1, containerName: 'main', content: mainText(), isEventCapture: 1,
      }),
    ],
  }
}

// One text container per brightness level 0..4 (SDK: textColor 0..4, default 4).
function brightPage() {
  const rows = [0, 1, 2, 3, 4].map(level =>
    new TextContainerProperty({
      xPosition: 0, yPosition: 8 + level * 54, width: 576, height: 50,
      borderWidth: 0, borderColor: 5, paddingLength: 4,
      containerID: 10 + level, containerName: `b${level}`,
      content: `level ${level}  ■■■■ □□□□ ★ Pack the suitcase`,
      textColor: level,
      isEventCapture: level === 4 ? 1 : 0,
    }),
  )
  return { containerTotalNum: rows.length, textObject: rows }
}

// Glasses updates go through one queue with a timeout so a stuck call never blocks the rest.
let queue = Promise.resolve()
function enqueue(label: string, fn: () => Promise<unknown>) {
  queue = queue.then(async () => {
    const t0 = performance.now()
    try {
      const res = await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000))])
      log('display', { label, ok: res, ms: Math.round(performance.now() - t0) })
    } catch (e) {
      log('display-error', { label, error: String(e), ms: Math.round(performance.now() - t0) })
    }
  })
}

let pendingText = false
function refresh() {
  if (mode !== 'main' || pendingText) return
  pendingText = true
  enqueue('upgrade', async () => {
    pendingText = false
    return bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: 1, containerName: 'main', content: mainText() }))
  })
}

function setMode(m: Mode) {
  mode = m
  log('mode', { mode: m })
  const page = m === 'bright' ? brightPage() : mainPage()
  enqueue(`rebuild-${m}`, () => bridge.rebuildPageContainer(new RebuildPageContainer(page)))
}

const created = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer(mainPage()))
log('startup-page', { result: created })

// ---------- events ----------
const typeName = (t: number | undefined) => (t === undefined ? 'undefined(=CLICK)' : (OsEventTypeList[t] ?? String(t)))
const sourceName = (s: number | undefined) =>
  ({ 0: 'none', 1: 'glasses-R', 2: 'ring', 3: 'glasses-L' } as Record<number, string>)[s ?? 0] ?? String(s)

let imuWindowStart = performance.now()
let imuWindowCount = 0

bridge.onEvenHubEvent(event => {
  const sys = event.sysEvent
  // IMU first: it is the high-rate stream.
  if (sys && sys.eventType === OsEventTypeList.IMU_DATA_REPORT) {
    const d: { x?: number; y?: number; z?: number } = sys.imuData ?? {}
    imuCount++
    imuWindowCount++
    const now = performance.now()
    if (now - imuWindowStart >= 2000) {
      imuRate = (imuWindowCount * 1000) / (now - imuWindowStart)
      imuWindowStart = now
      imuWindowCount = 0
    }
    log('imu', { x: d.x, y: d.y, z: d.z, mark, visibility: document.visibilityState })
    lastImu = `${fmt(d.x)} ${fmt(d.y)} ${fmt(d.z)}`
    if (imuCount % 3 === 0) refresh()
    return
  }

  if (event.audioEvent) return

  const envelope = sys ? 'sys' : event.textEvent ? 'text' : event.listEvent ? 'list' : 'other'
  const raw = sys ?? event.textEvent ?? event.listEvent
  const t = raw?.eventType as number | undefined
  const source = (sys?.eventSource as number | undefined)
  const name = typeName(t)
  log('input', {
    envelope, eventType: t ?? null, name, source: source ?? null, sourceName: sourceName(source),
    visibility: document.visibilityState, mode, raw: JSON.parse(JSON.stringify(event)),
  })

  // Reaction test: time from cue shown to the event arriving.
  if (reactCue) {
    const isTap = envelope === 'sys' && (t === undefined || t === OsEventTypeList.CLICK_EVENT)
    const isSwipe = envelope === 'text' && (t === OsEventTypeList.SCROLL_TOP_EVENT || t === OsEventTypeList.SCROLL_BOTTOM_EVENT)
    if ((reactCue.want === 'tap' && isTap) || (reactCue.want === 'swipe' && isSwipe)) {
      const ms = Math.round(performance.now() - reactCue.at)
      log('reaction', { want: reactCue.want, ms })
      lastEvent = `reaction ${reactCue.want} ${ms} ms`
      reactCue = null
      mode = 'main'
      refresh()
      return
    }
  }

  if (envelope === 'sys' && t === OsEventTypeList.DOUBLE_CLICK_EVENT) {
    lastEvent = `DOUBLE ${sourceName(source)}`
    refresh()
    // Probe does not exit on double press: we want to count it, not leave. Use the phone button to exit.
    return
  }
  if (envelope === 'sys' && (t === OsEventTypeList.SYSTEM_EXIT_EVENT || t === OsEventTypeList.ABNORMAL_EXIT_EVENT)) {
    bridge.imuControl(false)
    flush()
    return
  }
  if (envelope === 'sys' && t === OsEventTypeList.FOREGROUND_EXIT_EVENT) {
    flush()
  }
  lastEvent = `${name} ${sourceName(source)}`
  if (mode === 'main') refresh()
})

// ---------- phone controls ----------
async function setImu(on: boolean, pace = imuPace) {
  imuPace = pace
  const ok = await bridge.imuControl(on, pace)
  imuOn = on && !!ok
  log('imu-control', { on, pace, ok })
  if (!on) lastImu = '(imu off)'
  $('imuState').textContent = imuOn ? `ON P${pace}` : 'OFF'
  refresh()
}

document.querySelectorAll<HTMLButtonElement>('[data-mark]').forEach(b =>
  b.addEventListener('click', () => {
    mark = b.dataset.mark!
    log('mark', { mark })
    $('mark').textContent = mark
    refresh()
  }),
)
$('imuOn').addEventListener('click', () => setImu(true, Number(($('pace') as HTMLSelectElement).value)))
$('imuOff').addEventListener('click', () => setImu(false))
$('bright').addEventListener('click', () => setMode(mode === 'bright' ? 'main' : 'bright'))
for (const want of ['tap', 'swipe'] as const) {
  $(`react-${want}`).addEventListener('click', () => {
    if (mode !== 'main') setMode('main')
    clearTimeout(reactTimer)
    lastEvent = 'get ready...'
    refresh()
    reactTimer = window.setTimeout(() => {
      enqueue('cue', async () => {
        const ok = await bridge.textContainerUpgrade(
          new TextContainerUpgrade({ containerID: 1, containerName: 'main', content: `\n\n   >>> ${want.toUpperCase()} NOW <<<` }),
        )
        reactCue = { at: performance.now(), want } // start after the cue was accepted by the bridge
        log('reaction-cue', { want })
        return ok
      })
    }, 2000 + Math.random() * 2000)
  })
}
$('note').addEventListener('click', () => {
  const text = ($('noteText') as HTMLInputElement).value
  log('note', { text })
  ;($('noteText') as HTMLInputElement).value = ''
})
$('exit').addEventListener('click', async () => {
  await setImu(false)
  await flush()
  bridge.shutDownPageContainer(1)
})
$('session').textContent = session
