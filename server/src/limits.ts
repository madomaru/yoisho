// Line-length limits (docs/interfaces.md §1) and helpers for language detection / trimming.
import type { Lang } from './types.ts'

type Limits = Record<Lang, { text: number; title: number; why: number }>

/** Lengths the prompt asks for (targets). Shorter is better on the glasses. */
export const LIMITS: Limits = {
  en: { text: 30, title: 24, why: 34 },
  ja: { text: 16, title: 12, why: 17 },
}

/**
 * Hard limits for the last-resort cut: what still fits one line on the glasses
 * (app/src/ui/layouts.ts, CJK ≈ 20 px). The model often goes a few characters
 * over the Japanese target, so these leave room instead of cutting mid-word.
 * ja: step box 512 px (nudge 448 − "▶ ") → 21, header 340 → 17, sub 544 − "なぜ: " → 24.
 * en is unchanged (its targets already fit).
 */
export const CLIP_LIMITS: Limits = {
  en: LIMITS.en,
  ja: { text: 21, title: 17, why: 24 },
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
  if (lang === 'ja') return chars.slice(0, max - 1).join('') + '…'
  let cut = chars.slice(0, max + 1).join('')
  const sp = cut.lastIndexOf(' ')
  cut = sp > max * 0.5 ? cut.slice(0, sp) : chars.slice(0, max).join('')
  return cut.replace(/[\s,;:-]+$/, '').replace(/\s+(and|or|the|a|an|to|of|with|your|then)$/i, '')
}
