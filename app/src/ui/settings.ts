// F-18 settings: persisted with bridge.setLocalStorage (the only reliable store
// in the Even app WebView), falling back to browser localStorage.
import type { Lang } from '../shared/types'
import { DEFAULT_SETTINGS, type Settings } from '../state/types'

const KEY = 'yoisho.settings'

export interface KV {
  get(key: string): Promise<string>
  set(key: string, value: string): Promise<unknown>
}

export function phoneLang(nav: { language?: string } = globalThis.navigator ?? {}): Lang {
  return (nav.language ?? '').toLowerCase().startsWith('ja') ? 'ja' : 'en'
}

export function resolveUiLang(s: Settings, nav?: { language?: string }): Lang {
  return s.lang === 'auto' ? phoneLang(nav) : s.lang
}

export function parseSettings(raw: string | null | undefined): Settings {
  try {
    const o = JSON.parse(raw || '{}') as Partial<Settings> & { nudgeMin?: number }
    // Migration: the old "nudgeMin" (0 / 5 / 10) becomes off / auto.
    const nudge: Settings['nudge'] =
      o.nudge === 'off' || o.nudge === 'auto'
        ? o.nudge
        : o.nudgeMin === 0
          ? 'off'
          : typeof o.nudgeMin === 'number'
            ? 'auto'
            : DEFAULT_SETTINGS.nudge
    return {
      lang: o.lang === 'en' || o.lang === 'ja' ? o.lang : 'auto',
      autoSitUp: typeof o.autoSitUp === 'boolean' ? o.autoSitUp : DEFAULT_SETTINGS.autoSitUp,
      nudge,
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export async function loadSettings(kv: KV | null): Promise<Settings> {
  let raw = ''
  try {
    if (kv) raw = await kv.get(KEY)
  } catch {
    /* fall through */
  }
  if (!raw) {
    try {
      raw = localStorage.getItem(KEY) ?? ''
    } catch {
      /* no storage */
    }
  }
  return parseSettings(raw)
}

export async function saveSettings(kv: KV | null, s: Settings): Promise<void> {
  const raw = JSON.stringify(s)
  try {
    localStorage.setItem(KEY, raw)
  } catch {
    /* ignore */
  }
  try {
    if (kv) await kv.set(KEY, raw)
  } catch {
    /* ignore: localStorage copy is kept */
  }
}
