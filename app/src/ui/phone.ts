// Phone-side page inside the Even app: text input fallback (F-01), settings
// (F-18), and a small debug panel. Dark, Even style. No glasses UI here.
import type { Lang } from '../shared/types'
import type { Settings, State } from '../state/types'

export interface PhoneCallbacks {
  submit(text: string): void
  settings(s: Settings): void
}

const T = {
  en: {
    title: 'Yoisho',
    tagline: 'yo-ee-sho — the Japanese "heave-ho" for getting off the couch.',
    inputLabel: 'Type the task (when voice is not available)',
    placeholder: 'e.g. pack for tomorrow’s trip',
    send: 'Start',
    settings: 'Settings',
    lang: 'Language',
    auto: 'Auto (phone)',
    sitUp: 'Sit-up auto-detect',
    on: 'On',
    off: 'Off',
    nudge: 'Nudge when stuck',
    min: (n: number) => `${n} min`,
    debug: 'Debug',
  },
  ja: {
    title: 'Yoisho',
    tagline: 'よいしょ — 重い腰を上げるときの掛け声。',
    inputLabel: 'やることを入力（音声が使えないとき）',
    placeholder: '例：明日の出張の荷造り',
    send: 'はじめる',
    settings: '設定',
    lang: '言語',
    auto: '自動（スマホの言語）',
    sitUp: '起き上がりの自動判定',
    on: 'オン',
    off: 'オフ',
    nudge: '止まった時の声かけ',
    min: (n: number) => `${n}分`,
    debug: 'デバッグ',
  },
}

const CSS = `
:root { color-scheme: dark; }
body { background:#111; color:#fff; font-family: "FK Grotesk Neue", system-ui, -apple-system, "Hiragino Sans", "Source Han Sans", sans-serif; letter-spacing:-0.01em; }
#app { padding: 20px; max-width: 560px; margin: 0 auto; box-sizing: border-box; }
h1 { font-size: 34px; font-weight: 700; letter-spacing: -0.02em; margin: 8px 0 4px; }
.tag { color:#8a8a8a; font-size: 13px; margin: 0 0 24px; }
.card { background:#1a1a1a; border-radius: 16px; padding: 16px; margin-bottom: 24px; }
.label { font-size: 11px; font-weight: 500; letter-spacing: .04em; text-transform: uppercase; color:#8a8a8a; margin: 0 0 12px; }
form.task { display:flex; gap: 8px; }
input[type=text] { flex:1; min-width:0; background: rgba(255,255,255,.08); color:#fff; border:0; border-radius: 12px; padding: 12px; font-size:16px; }
button { background:#FEF991; color:#111; border:0; border-radius: 12px; padding: 12px 16px; font-size:16px; font-weight:600; }
.row { display:flex; justify-content:space-between; align-items:center; padding: 10px 0; border-top: 1px solid #262626; font-size:16px; gap: 12px; }
.row:first-of-type { border-top:0; }
.seg { display:flex; background: rgba(255,255,255,.08); border-radius: 10px; padding: 2px; }
.seg button { background: transparent; color:#8a8a8a; padding: 6px 10px; font-size: 13px; font-weight: 500; border-radius: 8px; }
.seg button.on { background:#FEF991; color:#111; }
pre { color:#8a8a8a; font-size: 12px; white-space: pre-wrap; word-break: break-word; margin:0; }
details summary { color:#8a8a8a; font-size: 13px; cursor:pointer; }
`

export interface Phone {
  update(s: State, extra?: Record<string, unknown>): void
  log(line: string): void
}

export function mountPhone(root: HTMLElement, initial: Settings, uiLang: Lang, cb: PhoneCallbacks): Phone {
  const style = document.createElement('style')
  style.textContent = CSS
  document.head.appendChild(style)

  let settings = { ...initial }
  let lang = uiLang
  const logs: string[] = []
  let lastDebug = ''

  function seg<K extends keyof Settings>(key: K, opts: [Settings[K], string][]): string {
    return `<div class="seg" data-key="${key}">${opts
      .map(([v, l]) => `<button type="button" data-v='${JSON.stringify(v)}' class="${settings[key] === v ? 'on' : ''}">${l}</button>`)
      .join('')}</div>`
  }

  function draw() {
    const t = T[lang]
    root.innerHTML = `
      <h1>${t.title}</h1>
      <p class="tag">${t.tagline}</p>
      <div class="card">
        <p class="label">${t.inputLabel}</p>
        <form class="task"><input type="text" id="task" placeholder="${t.placeholder}" autocomplete="off" /><button type="submit">${t.send}</button></form>
      </div>
      <div class="card">
        <p class="label">${t.settings}</p>
        <div class="row"><span>${t.lang}</span>${seg('lang', [['auto', t.auto], ['en', 'English'], ['ja', '日本語']])}</div>
        <div class="row"><span>${t.sitUp}</span>${seg('autoSitUp', [[true, t.on], [false, t.off]])}</div>
        <div class="row"><span>${t.nudge}</span>${seg('nudgeMin', [[0, t.off], [5, t.min(5)], [10, t.min(10)]])}</div>
      </div>
      <details class="card"><summary>${t.debug}</summary><pre id="dbg"></pre></details>`
    const form = root.querySelector('form.task') as HTMLFormElement
    const input = root.querySelector('#task') as HTMLInputElement
    form.addEventListener('submit', e => {
      e.preventDefault()
      const v = input.value.trim()
      if (!v) return
      input.value = ''
      input.blur()
      cb.submit(v)
    })
    root.querySelectorAll<HTMLElement>('.seg').forEach(el => {
      el.addEventListener('click', e => {
        const b = (e.target as HTMLElement).closest('button')
        if (!b) return
        const key = el.dataset.key as keyof Settings
        settings = { ...settings, [key]: JSON.parse(b.dataset.v!) }
        cb.settings(settings)
        draw()
      })
    })
    ;(root.querySelector('#dbg') as HTMLElement).textContent = lastDebug
  }
  draw()

  return {
    update(s, extra = {}) {
      if (s.uiLang !== lang || JSON.stringify(s.settings) !== JSON.stringify(settings)) {
        lang = s.uiLang
        settings = { ...s.settings }
        draw()
      }
      lastDebug = [
        `screen: ${s.screen}${s.screen === 'step' ? ` (${s.mode})` : ''}  step: ${s.index + 1}/${s.plan?.steps.length ?? '-'}`,
        `posture: ${s.posture}  plan: ${s.plan?.source ?? '-'}  pending: ${s.restPending}`,
        ...Object.entries(extra).map(([k, v]) => `${k}: ${String(v)}`),
        '',
        ...logs,
      ].join('\n')
      const el = root.querySelector('#dbg')
      if (el) el.textContent = lastDebug
    },
    log(line) {
      logs.unshift(`${new Date().toLocaleTimeString()} ${line}`)
      logs.length = Math.min(logs.length, 12)
    },
  }
}
