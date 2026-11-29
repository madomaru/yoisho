// Celebration timing (F-05 / F-11). The pattern is still being tuned with the
// user: change only these values.
export const CELEBRATION = {
  /** "DONE only" (twinkle + DONE!) is shown this long; taps are ignored meanwhile (F-11). */
  DONE_HOLD_MS: 1200,
  /** One brightness step of the crossfade (textColor 0–4). */
  CROSSFADE_STEP_MS: 166,
  /**
   * Overlap of the crossfade. 0 = "O0": celebration out and next step in change
   * on the same tick (≈0.67 s). n > 0: the next step starts fading in n steps
   * before the celebration starts fading out.
   */
  CROSSFADE_LEAD_STEPS: 0,
}

/** Brightness the DONE overlay starts its fade from. */
export const FX_LEVEL = 4

/** Next step brightness at fade tick k (1 → 4). */
export function fadeInLevel(k: number): number {
  return Math.max(1, Math.min(4, 1 + k))
}

/** Celebration brightness at fade tick k (FX_LEVEL → 0; 0 = gone). */
export function fadeOutLevel(k: number, lead = CELEBRATION.CROSSFADE_LEAD_STEPS): number {
  return Math.max(0, Math.min(FX_LEVEL, FX_LEVEL - 1 - (k - lead)))
}

/** Number of fade ticks after tick 0 until both sides have settled. */
export function fadeTicks(lead = CELEBRATION.CROSSFADE_LEAD_STEPS): number {
  return Math.max(3, FX_LEVEL - 1 + lead)
}
