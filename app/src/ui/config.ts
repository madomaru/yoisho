// Tunable display values. The celebration → next step transition is still
// being decided; change it only here.
export const UI_CONFIG = {
  /**
   * Celebration → next step transition, total ms. The celebration text fades
   * 4→0, then the step page fades 0→4 (textContainerUpgrade textColor, 5 levels).
   * The steps are derived from this value. 0 = instant cut.
   */
  CROSSFADE_MS: 600,
  /** Per bridge call cap (N-08). */
  CALL_TIMEOUT_MS: 3000,
}

/** Brightness levels for one fade (from → to, inclusive), 0–4. */
export function fadeLevels(from: number, to: number): number[] {
  const out: number[] = []
  const d = from <= to ? 1 : -1
  for (let v = from; v !== to + d; v += d) out.push(v)
  return out
}
