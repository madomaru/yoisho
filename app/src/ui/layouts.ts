// Page layouts (≤5 text containers). Positions come from the design canvas.
// A layout change = rebuildPageContainer; same layout = textContainerUpgrade only.

export interface Box {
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

export type LayoutId = 'plain' | 'step' | 'stepNudge' | 'twinkle' | 'twinkleFull'

const header: Box = { id: 1, name: 'header', x: 16, y: 12, w: 340, h: 27 }
const progress: Box = { id: 2, name: 'progress', x: 392, y: 12, w: 168, h: 27 }
const hint: Box = { id: 5, name: 'hint', x: 16, y: 249, w: 544, h: 27, capture: true }

export const LAYOUTS: Record<LayoutId, Box[]> = {
  // 01 / 02 / 09 / 13 / 14 / 15 / blank
  plain: [header, progress, { id: 3, name: 'body', x: 16, y: 58, w: 544, h: 182 }, hint],
  // 04 / 06 / 10 / 11
  step: [
    header,
    progress,
    { id: 3, name: 'step', x: 16, y: 58, w: 544, h: 79, border: 2, radius: 6, padding: 14 },
    { id: 4, name: 'sub', x: 16, y: 148, w: 544, h: 60 },
    hint,
  ],
  // 12 nudge: heavier border
  stepNudge: [
    header,
    progress,
    { id: 3, name: 'step', x: 16, y: 58, w: 544, h: 79, border: 4, radius: 6, padding: 12 },
    { id: 4, name: 'sub', x: 16, y: 148, w: 544, h: 60 },
    hint,
  ],
  // 05 / 07: one full-screen container, the only thing updated per frame
  twinkle: [{ id: 1, name: 'fx', x: 0, y: 0, w: 576, h: 288, capture: true }],
  // 08: full star field in two halves (≤1000 bytes each) + static centre label
  twinkleFull: [
    { id: 1, name: 'fxL', x: 0, y: 0, w: 288, h: 288, capture: true },
    { id: 2, name: 'fxR', x: 288, y: 0, w: 288, h: 288 },
    { id: 3, name: 'label', x: 0, y: 135, w: 576, h: 27 },
  ],
}

/** Inner text width of a box (border + padding on both sides). */
export function innerWidth(b: Box): number {
  return b.w - 2 * ((b.border ?? 0) + (b.padding ?? 0))
}

export function box(layout: LayoutId, name: string): Box {
  const b = LAYOUTS[layout].find(x => x.name === name)
  if (!b) throw new Error(`no box ${name} in ${layout}`)
  return b
}
