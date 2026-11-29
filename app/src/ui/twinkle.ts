// Star twinkle (F-05 / F-06 / F-17). Star positions are fixed; only the symbol
// changes per frame: · → + → * → ★ → * → +  (≈250 ms × 6). The whole effect is
// one full-screen text container updated with textContainerUpgrade.
import { padTo, textWidth } from './measure'

export const TWINKLE = ['·', '+', '*', '★', '*', '+'] as const
export const ROWS = 10 // 288 / 27
const CENTER_ROW = 5
const W = 576

type Star = [row: number, x: number, phase: number]

/** 07 / 05: a few stars around the centre text. */
const RING: Star[] = [
  [2, 150, 0], [2, 400, 2],
  [3, 260, 1],
  [4, 90, 3], [4, 470, 1],
  [CENTER_ROW, 60, 2], [CENTER_ROW, 500, 0],
  [6, 120, 1], [6, 430, 3],
  [7, 300, 2],
  [8, 180, 0], [8, 380, 1],
]

/** 08: stars fill the screen. */
const FULL: Star[] = (() => {
  const out: Star[] = []
  for (let r = 0; r < ROWS; r++) {
    const xs = r === CENTER_ROW ? [20, 520] : [20, 110, 200, 290, 380, 470, 540].map(x => x + ((r * 37) % 45))
    xs.forEach((x, i) => out.push([r, Math.min(x, 545), (r + i) % 3]))
  }
  return out
})()

/** Phase offset per star makes it twinkle rather than blink in sync. */
function symbol(frame: number, phase: number, full: boolean): string {
  const f = Math.min(frame, TWINKLE.length - 1)
  if (full) return TWINKLE[(f + phase) % TWINKLE.length]
  return TWINKLE[Math.min(TWINKLE.length - 1, Math.max(0, f - (phase % 2)))]
}

export function twinkleFrame(frame: number, label: string, full = false): string {
  return starText(full ? FULL : RING, frame, full, 0, W, label)
}

/**
 * 08 full field, split in two half-width containers (a full-width field is
 * ~1100 bytes and the simulator rejects upgrades that big) plus a static
 * centre label container.
 */
export function twinkleSplit(frame: number): { left: string; right: string } {
  return {
    left: starText(FULL, frame, true, 0, W / 2),
    right: starText(FULL, frame, true, W / 2, W),
  }
}

/** The label alone on the centre row, padded to the centre. */
export function labelLine(label: string): string {
  return padTo(0, Math.round((W - textWidth(label)) / 2)) + label
}

export const LABEL_ROW = CENTER_ROW

function starText(stars: Star[], frame: number, full: boolean, x0: number, x1: number, label?: string): string {
  const lines: string[] = []
  for (let r = 0; r < ROWS; r++) {
    const row = stars.filter(s => s[0] === r && s[1] >= x0 && s[1] < x1).sort((a, b) => a[1] - b[1])
    let line = ''
    let x = 0
    const labelX = label ? Math.round((W - textWidth(label)) / 2) : 0
    let labelDone = !label || r !== CENTER_ROW
    for (const [, sx, ph] of row) {
      if (!labelDone && sx > labelX) {
        line += padTo(x, labelX) + label
        x = textWidth(line)
        labelDone = true
      }
      line += padTo(x, sx - x0) + symbol(frame, ph, full)
      x = textWidth(line)
    }
    if (!labelDone) line += padTo(x, labelX) + label
    lines.push(line.length ? line : ' ')
  }
  return lines.join('\n')
}
