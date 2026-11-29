// Line-length limits (docs/interfaces.md §1) and helpers for language detection / trimming.
import type { Lang } from './types.ts'

export const LIMITS: Record<Lang, { text: number; title: number; why: number }> = {
  en: { text: 30, title: 24, why: 34 },
  ja: { text: 16, title: 12, why: 17 },
}

const JA_RE = /[぀-ヿ㐀-鿿ｦ-ﾟ]/

export function detectLang(s: string): Lang {
  return JA_RE.test(s) ? 'ja' : 'en'
}

/** Hard-truncates as a last resort. EN cuts at a word boundary and drops dangling words like "and". */
export function clip(s: string, max: number, lang: Lang): string {
  let t = String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  if (lang === 'en') t = t.replace(/[.!。]+$/, '')
  else t = t.replace(/[。．.!！]+$/, '')
  const chars = [...t]
  if (chars.length <= max) return t
  if (lang === 'ja') return chars.slice(0, max).join('')
  let cut = chars.slice(0, max + 1).join('')
  const sp = cut.lastIndexOf(' ')
  cut = sp > max * 0.5 ? cut.slice(0, sp) : chars.slice(0, max).join('')
  return cut.replace(/[\s,;:-]+$/, '').replace(/\s+(and|or|the|a|an|to|of|with|your|then)$/i, '')
}
