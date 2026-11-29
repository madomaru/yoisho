// Rough pixel width of text in the G2 firmware font (one size, line height 27 px).
// Not pixel exact (that needs @evenrealities/pretext, not installed); values
// are calibrated against the simulator, rounded up so a step stays on one line.

const NARROW = new Set("il.,:;'!|`ijl")
const SEMI = new Set('frtI()[]{}"-/\\')
const WIDE = new Set('mwMW@%')

export function charWidth(ch: string): number {
  // Calibrated in the simulator (2026-11-29): a≈10.6 A≈12.6 i≈4.5 m≈15.6 space≈5 ★/■/CJK≈19.6 ↓≈13.6
  if (ch === ' ') return 5
  if (ch === '·') return 5
  if (NARROW.has(ch)) return 5
  if (SEMI.has(ch)) return 7
  if (WIDE.has(ch)) return 16
  if (ch === '+') return 10
  if (ch === '*') return 8
  if ('■□★◆▶'.includes(ch)) return 20
  if ('↑↓'.includes(ch)) return 14
  const cp = ch.codePointAt(0) ?? 0
  if (cp >= 0x3000) return 20 // CJK, kana, full width
  if (ch >= 'A' && ch <= 'Z') return 13
  return 11
}

export function textWidth(text: string): number {
  let w = 0
  for (const ch of text) w += charWidth(ch)
  return w
}

/** Cut `text` so it fits `maxPx` on one line, ending with "..." when cut. */
export function fitLine(text: string, maxPx: number): string {
  if (textWidth(text) <= maxPx) return text
  const ell = '...'
  const budget = maxPx - textWidth(ell)
  let out = ''
  let w = 0
  for (const ch of text) {
    const cw = charWidth(ch)
    if (w + cw > budget) break
    out += ch
    w += cw
  }
  return out.trimEnd() + ell
}

/** Keep the last `maxLines` wrapped lines of `text` (for the live transcript). */
export function tailLines(text: string, maxPx: number, maxLines: number): string {
  const words = text.split(/(\s+)/)
  const lines: string[] = []
  let cur = ''
  for (const tok of words) {
    for (const piece of splitLong(tok, maxPx)) {
      if (textWidth(cur + piece) > maxPx && cur.trim()) {
        lines.push(cur.trimEnd())
        cur = piece.trimStart()
      } else cur += piece
    }
  }
  if (cur.trim()) lines.push(cur.trimEnd())
  return lines.slice(-maxLines).join('\n')
}

function splitLong(tok: string, maxPx: number): string[] {
  if (textWidth(tok) <= maxPx) return [tok]
  const out: string[] = []
  let cur = ''
  for (const ch of tok) {
    if (textWidth(cur + ch) > maxPx) {
      out.push(cur)
      cur = ''
    }
    cur += ch
  }
  if (cur) out.push(cur)
  return out
}

/** Spaces that move the pen from `fromPx` to about `toPx`. */
export function padTo(fromPx: number, toPx: number): string {
  const n = Math.max(0, Math.round((toPx - fromPx) / charWidth(' ')))
  return ' '.repeat(n)
}
