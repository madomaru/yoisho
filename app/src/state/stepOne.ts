// Step-1 behaviour when the user is lying down (F-10 / F-21, 2026-11-29 16:10).
// Lying → 13 Thinking, `first` only (Haiku decides needsUp), then `rest` with
// firstFixed = first.text. needsUp → 04 "Sit up" with a 3-2-1 countdown;
// otherwise a normal step 1 that is doable lying down.
// Everything about the sit-up step lives here (+ the 'sitUp' view variant in ui/view.ts).
import type { SitUp, State } from './types'

/** 2 s after 04 appears the countdown starts (F-21). */
export const COUNTDOWN_DELAY_MS = 2000
/** 3 → 2 → 1 → SIT UP!, 1 s each. */
export const COUNTDOWN_STEP_MS = 1000
/** No sit-up 8 s after SIT UP! → "Not yet? That's OK." (no automatic repeat). */
export const NOT_YET_MS = 8000
/** Icon animation frame (mic waves, hourglass sand, lying → sitting): ≤1 image per 0.5 s (F-20). */
export const ICON_FRAME_MS = 500

export const SITUP_WAIT: SitUp = { phase: 'wait', n: 3 }

/** Is the task requested in the lying (sequential) flow? */
export function startsLying(s: State): boolean {
  return s.settings.autoSitUp && s.posture === 'lying'
}

/** Is the current step the auto-detected sit-up step? */
export function onSitUpStep(s: State): boolean {
  return s.screen === 'step' && s.index === 0 && !!s.plan?.sitUpFirst
}
