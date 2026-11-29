// Page layouts. Positions come from the design canvas (spec2/*.dc.html).
// A layout change = rebuildPageContainer; same layout (or a layout whose boxes
// are all already on the page) = textContainerUpgrade / updateImageRawData only.
// SDK limits (glasses-ui skill + d.ts): ≤12 containers, ≤8 text/list, ≤4 image,
// image w 20–288 / h 20–144, exactly one isEventCapture (text only).

export interface Box {
  kind?: 'text' | 'image'
  id: number
  name: string
  x: number
  y: number
  w: number
  h: number
  border?: number
  radius?: number
  padding?: number
  capture?: boolean
}

export type LayoutId =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'noHear'
  | 'plain'
  | 'step'
  | 'sitUp'
  | 'countdown'
  | 'sitUpGo'
  | 'notYet'
  | 'nudge'
  | 'stepFx'
  | 'twinkle'
  | 'twinkleFull'

const header: Box = { id: 1, name: 'header', x: 16, y: 12, w: 340, h: 27 }
const progress: Box = { id: 2, name: 'progress', x: 392, y: 12, w: 168, h: 27 }
// Taller than one line (27) so the event-capture container never overflows and scrolls on a swipe.
const hint: Box = { id: 5, name: 'hint', x: 16, y: 249, w: 544, h: 34, capture: true }
const stepBox: Box = { id: 3, name: 'step', x: 16, y: 58, w: 544, h: 79, border: 2, radius: 6, padding: 14 }
const sub: Box = { id: 4, name: 'sub', x: 16, y: 148, w: 544, h: 60 }
const body: Box = { id: 3, name: 'body', x: 16, y: 58, w: 544, h: 182 }
const img = (x: number, y: number, w: number, h: number): Box => ({ kind: 'image', id: 6, name: 'icon', x, y, w, h })
/** DONE overlay kept on the step page while it fades out (F-05 crossfade). */
const fx: Box = { id: 7, name: 'fx', x: 0, y: 0, w: 576, h: 288 }

export const LAYOUTS: Record<LayoutId, Box[]> = {
  // 01: header + hint + mic 48×48
  idle: [header, progress, hint, img(264, 104, 48, 48)],
  // 02: mic 64×64 (2 frames), live transcript right of it
  listening: [header, progress, { id: 3, name: 'body', x: 100, y: 104, w: 460, h: 54 }, hint, img(16, 86, 64, 64)],
  // 13: hourglass 64×64 (2 frames) + small dots, no text explanation
  thinking: [header, progress, { id: 3, name: 'body', x: 266, y: 158, w: 80, h: 27 }, hint, img(256, 84, 64, 64)],
  // 14: mic × 64×64 + "Try again"
  noHear: [header, progress, { id: 3, name: 'body', x: 240, y: 158, w: 200, h: 27 }, hint, img(256, 76, 64, 64)],
  // 09 / 15 / blank
  plain: [header, progress, body, hint],
  // 06 / 10 / 11 (and 04e: step 1 doable lying)
  step: [header, progress, stepBox, sub, hint],
  // 04: lying → sitting person 136×64 left of a narrower step box
  sitUp: [header, progress, { ...stepBox, x: 168, w: 392 }, sub, hint, img(16, 66, 136, 64)],
  // 04b: dotted digit 90×120 + "get ready"
  countdown: [header, progress, { id: 3, name: 'body', x: 238, y: 186, w: 140, h: 27 }, hint, img(243, 50, 90, 120)],
  // 04c: SIT UP! in a star block
  sitUpGo: [header, progress, { id: 3, name: 'body', x: 136, y: 66, w: 320, h: 135 }, hint],
  // 04d: Not yet? That's OK.
  notYet: [header, progress, { id: 3, name: 'body', x: 16, y: 108, w: 544, h: 27 }, hint],
  // 12: clock 48×48 left of a narrower, heavier step box
  nudge: [header, progress, { ...stepBox, x: 80, w: 480, border: 4, padding: 12 }, sub, hint, img(16, 74, 48, 48)],
  // 07 → 06 crossfade: the step page plus the fading DONE overlay (6 text containers, SDK allows 8).
  // Superset of 'step', so the end of the fade needs no rebuild.
  stepFx: [header, progress, stepBox, sub, hint, fx],
  // 05 / 07: one full-screen container, the only thing updated per frame
  twinkle: [{ id: 1, name: 'fx', x: 0, y: 0, w: 576, h: 288, capture: true }],
  // 08: full star field in two halves (≤1000 bytes each) + static centre label
  twinkleFull: [
    { id: 1, name: 'fxL', x: 0, y: 0, w: 288, h: 288, capture: true },
    { id: 2, name: 'fxR', x: 288, y: 0, w: 288, h: 288 },
    { id: 3, name: 'label', x: 0, y: 135, w: 576, h: 27 },
  ],
}

export const isImage = (b: Box) => b.kind === 'image'

/** Inner text width of a box (border + padding on both sides). */
export function innerWidth(b: Box): number {
  return b.w - 2 * ((b.border ?? 0) + (b.padding ?? 0))
}

export function box(layout: LayoutId, name: string): Box {
  const b = LAYOUTS[layout].find(x => x.name === name)
  if (!b) throw new Error(`no box ${name} in ${layout}`)
  return b
}

const same = (a: Box, b: Box) => JSON.stringify(a) === JSON.stringify(b)

/** Can `target` be shown on a page built as `page` without a rebuild? */
export function fitsOn(target: LayoutId, page: LayoutId): boolean {
  if (target === page) return true
  const have = LAYOUTS[page]
  return LAYOUTS[target].every(b => have.some(h => same(h, b)))
}
