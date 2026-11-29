// F-20 icons. ICONS maps an icon name to its frames (greyscale pixel arrays,
// one level 0–15 per pixel, row-major). The artwork is in art.ts (transcribed
// from the design canvas). Sizes must fit an image container (w 20–288,
// h 20–144); each layout in ui/layouts.ts has an image box of the same size.
import { ART } from './art'
import { encodeGray4Png } from './png'

export interface IconFrame {
  w: number
  h: number
  /** Level 0–15 per pixel (0 = off / transparent, 15 = brightest green). */
  px: Uint8Array
}

export type IconName = keyof typeof ART

/** name → frames. Animated: micListening, hourglass, sitUp (2 frames, ~0.5 s each). */
export const ICONS: Record<IconName, IconFrame[]> = ART

const cache = new Map<string, number[]>()

/** PNG bytes for one frame (cached), as number[] — what the host prefers. */
export function iconData(name: IconName, frame = 0): number[] {
  const frames = ICONS[name]
  const i = frame % frames.length
  const key = `${name}:${i}`
  let d = cache.get(key)
  if (!d) {
    const f = frames[i]
    d = Array.from(encodeGray4Png(f.w, f.h, f.px))
    cache.set(key, d)
  }
  return d
}
