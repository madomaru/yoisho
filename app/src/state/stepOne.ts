// Step-1 behaviour when the user is lying down (04 → 05).
// Requirements §14 is still open ("tasks doable lying down", "3, 2, 1, Sit up!"
// countdown). Everything about that decision lives here (+ shared/fixedSteps.ts
// and the 'sitUp' view variant in ui/view.ts) so it is easy to change.
import { SIT_UP } from '../shared/fixedSteps'
import type { Lang } from '../shared/types'
import type { Plan, State } from './types'

/** Do we show the instant "Sit up" step instead of waiting for the AI? */
export function startsLying(s: State): boolean {
  return s.settings.autoSitUp && s.posture === 'lying'
}

/** Placeholder plan shown instantly (N-01). The rest call fills steps 2–5. */
export function lyingPlan(task: string, lang: Lang): Plan {
  return {
    title: task,
    why: '',
    lang,
    steps: [SIT_UP[lang]],
    source: 'fallback',
    sitUpFirst: true,
  }
}

/** Is the current step the auto-detected sit-up step? */
export function onSitUpStep(s: State): boolean {
  return s.screen === 'step' && s.index === 0 && !!s.plan?.sitUpFirst
}
