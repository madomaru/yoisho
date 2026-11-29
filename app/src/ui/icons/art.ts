// REAL icon artwork (F-20), transcribed from the design canvas (spec2/*.dc.html):
// pixel-grid SVG rects in #3CFA44 with an opacity, rasterized here at an
// integer scale. Opacity → grey level: round(opacity × 15).
// To change the art, edit the rect lists below (x, y, w, h in grid units).
import type { IconFrame } from './index'

type Rect = [x: number, y: number, w: number, h: number]
interface Layer {
  /** 0–1, as in the SVG `opacity`. */
  opacity: number
  rects: Rect[]
}
interface Art {
  /** viewBox size (grid units). */
  vw: number
  vh: number
  layers: Layer[]
}

/** Rasterize at w×h px (integer multiples of the grid). */
export function rasterize(art: Art, w: number, h: number): IconFrame {
  const sx = w / art.vw
  const sy = h / art.vh
  const px = new Uint8Array(w * h)
  for (const layer of art.layers) {
    const lv = Math.max(0, Math.min(15, Math.round(layer.opacity * 15)))
    for (const [x, y, rw, rh] of layer.rects)
      for (let py = Math.round(y * sy); py < Math.round((y + rh) * sy); py++)
        for (let qx = Math.round(x * sx); qx < Math.round((x + rw) * sx); qx++)
          if (qx >= 0 && qx < w && py >= 0 && py < h) px[py * w + qx] = Math.max(px[py * w + qx], lv)
  }
  return { w, h, px }
}

const MIC: Rect[] = [
  [6, 1, 4, 8],
  [4, 6, 1, 3],
  [11, 6, 1, 3],
  [5, 9, 1, 1],
  [10, 9, 1, 1],
  [6, 10, 4, 1],
  [7, 11, 2, 2],
  [5, 13, 6, 1],
]
const WAVES: Rect[] = [
  [2, 4, 1, 4],
  [0, 3, 1, 6],
  [13, 4, 1, 4],
  [15, 3, 1, 6],
]
const HOURGLASS: Rect[] = [
  [3, 1, 10, 1],
  [3, 14, 10, 1],
  [4, 2, 1, 2],
  [11, 2, 1, 2],
  [5, 4, 1, 1],
  [10, 4, 1, 1],
  [6, 5, 1, 1],
  [9, 5, 1, 1],
  [6, 10, 1, 1],
  [9, 10, 1, 1],
  [5, 11, 1, 1],
  [10, 11, 1, 1],
  [4, 12, 1, 2],
  [11, 12, 1, 2],
]
/** Frame A (canvas): sand still on top, a stream, a pile at the bottom. */
const SAND_A_TOP: Rect[] = [
  [5, 2, 6, 1],
  [6, 3, 4, 1],
]
const SAND_A: Rect[] = [
  [7, 6, 2, 4],
  [6, 12, 4, 1],
  [5, 13, 6, 1],
]
/** Frame B (drawn here in the same style): less sand on top, a taller pile. */
const SAND_B_TOP: Rect[] = [[6, 3, 4, 1]]
const SAND_B: Rect[] = [
  [7, 6, 2, 4],
  [7, 11, 2, 1],
  [6, 12, 4, 1],
  [5, 13, 6, 1],
]
const CROSS: Rect[] = [
  [2, 2, 2, 1], [3, 3, 2, 1], [4, 4, 2, 1], [5, 5, 2, 1], [6, 6, 2, 1], [7, 7, 2, 1], [8, 8, 2, 1],
  [9, 9, 2, 1], [10, 10, 2, 1], [11, 11, 2, 1], [12, 12, 2, 1],
  [12, 2, 2, 1], [11, 3, 2, 1], [10, 4, 2, 1], [9, 5, 2, 1], [8, 6, 2, 1], [6, 8, 2, 1], [5, 9, 2, 1],
  [4, 10, 2, 1], [3, 11, 2, 1], [2, 12, 2, 1],
]
const CLOCK: Rect[] = [
  [5, 1, 6, 1], [3, 2, 2, 1], [11, 2, 2, 1], [2, 3, 1, 2], [13, 3, 1, 2], [1, 5, 1, 6], [14, 5, 1, 6],
  [2, 11, 1, 2], [13, 11, 1, 2], [3, 13, 2, 1], [11, 13, 2, 1], [5, 14, 6, 1], [7, 4, 2, 5], [9, 8, 3, 1],
]
// Lying person → arrow → sitting person (viewBox 34×16).
const LYING: Rect[] = [
  [1, 8, 3, 3],
  [4, 9, 11, 2],
]
const ARROW: Rect[] = [
  [16, 7, 1, 1],
  [17, 8, 1, 1],
  [16, 9, 1, 1],
]
const SITTING: Rect[] = [
  [20, 1, 3, 3],
  [21, 4, 2, 6],
  [21, 10, 9, 2],
]
// Countdown digits, 6×8 grid ("3" from the canvas; "2" and "1" drawn in the same style).
const DIGITS: Record<'1' | '2' | '3', Rect[]> = {
  '3': [
    [0, 0, 6, 1],
    [5, 1, 1, 2],
    [1, 3, 5, 1],
    [5, 4, 1, 3],
    [0, 7, 6, 1],
  ],
  '2': [
    [0, 0, 6, 1],
    [5, 1, 1, 2],
    [0, 3, 6, 1],
    [0, 4, 1, 3],
    [0, 7, 6, 1],
  ],
  '1': [
    [1, 1, 2, 1],
    [3, 0, 2, 7],
    [1, 7, 6, 1],
  ],
}

const L = (opacity: number, rects: Rect[]): Layer => ({ opacity, rects })
const g16 = (...layers: Layer[]): Art => ({ vw: 16, vh: 16, layers })

export const ART = {
  /** 01 idle: 48×48, opacity .6. */
  micIdle: [rasterize(g16(L(0.6, MIC)), 48, 48)],
  /** 02 listening: 64×64, mic + sound waves (.5) coming and going. */
  micListening: [rasterize(g16(L(1, MIC)), 64, 64), rasterize(g16(L(1, MIC), L(0.5, WAVES)), 64, 64)],
  /** 13 thinking: 64×64, sand falling (2 frames). */
  hourglass: [
    rasterize(g16(L(1, HOURGLASS), L(1, SAND_A), L(0.55, SAND_A_TOP)), 64, 64),
    rasterize(g16(L(1, HOURGLASS), L(1, SAND_B), L(0.55, SAND_B_TOP)), 64, 64),
  ],
  /** 14 didn't hear: 64×64, dim mic + bright ×. */
  micX: [rasterize(g16(L(0.45, MIC), L(1, CROSS)), 64, 64)],
  /** 12 nudge: 48×48 clock. */
  clock: [rasterize(g16(L(1, CLOCK)), 48, 48)],
  /** 04 sit up: 136×64 (viewBox 34×16). Frame 0 lying lit, frame 1 sitting lit (canvas). */
  sitUp: [
    rasterize({ vw: 34, vh: 16, layers: [L(1, LYING), L(0.6, ARROW), L(0.45, SITTING)] }, 136, 64),
    rasterize({ vw: 34, vh: 16, layers: [L(0.45, LYING), L(0.6, ARROW), L(1, SITTING)] }, 136, 64),
  ],
  /** 04b countdown: 90×120 (6×8 grid × 15). */
  digit3: [rasterize({ vw: 6, vh: 8, layers: [L(1, DIGITS['3'])] }, 90, 120)],
  digit2: [rasterize({ vw: 6, vh: 8, layers: [L(1, DIGITS['2'])] }, 90, 120)],
  digit1: [rasterize({ vw: 6, vh: 8, layers: [L(1, DIGITS['1'])] }, 90, 120)],
}
