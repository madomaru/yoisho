// State machine types. Everything here is plain JSON so it can be snapshotted
// for the background WebView migration (N-09).
import type {
  FirstResponse,
  Lang,
  PlanSource,
  Posture,
  RestResponse,
  Step,
  StepsRequest,
} from '../shared/types'

export type Screen =
  | 'idle' // 01
  | 'listening' // 02
  | 'step' // 04 (sit-up variant) / 06 / 10 / 11 / 12 (modes)
  | 'niceYoisho' // 05
  | 'celebrate' // 07
  | 'rolling' // 08
  | 'oneMore' // 09
  | 'thinking' // 13
  | 'didntHear' // 14
  | 'bye' // 15
  | 'blank' // 09 after a while: quietly cleared

export type StepMode = 'normal' | 'smaller' | 'undone' | 'nudge'

/** Why we are listening: a new task, an F-07 correction mid-steps, or a 09 "tell me". */
export type ListenPurpose = 'task' | 'extra' | 'oneMore'

export interface Settings {
  lang: 'auto' | Lang
  autoSitUp: boolean
  /** F-14: off, or auto = 2 × the step's estSec (clamped 60–600 s). */
  nudge: 'off' | 'auto'
}

export const DEFAULT_SETTINGS: Settings = { lang: 'auto', autoSitUp: true, nudge: 'auto' }

export interface Plan {
  title: string
  why: string
  lang: Lang
  steps: Step[]
  source: PlanSource
  /** Step 1 is the fixed "Sit up" (auto-completed by IMU). See stepOne.ts. */
  sitUpFirst: boolean
}

export interface Listen {
  purpose: ListenPurpose
  partial: string
  /** Tap pressed: waiting for the final transcript. */
  sending: boolean
  returnTo: Screen
}

export type ThinkingFor = 'first' | 'next' | 'oneMore'

export interface State {
  screen: Screen
  /** Fixed UI strings language (settings, auto = phone language). */
  uiLang: Lang
  settings: Settings
  posture: Posture
  task: string
  plan: Plan | null
  /** A /api/steps rest (or extra / one-more) call is in flight. */
  restPending: boolean
  /** Index of the current step in plan.steps (= number of steps done). */
  index: number
  mode: StepMode
  smallerIdx: number
  /** Show the why line on the first step after speaking (F-14). */
  showWhy: boolean
  /** Nudge already shown for the current step (F-14: once). */
  nudged: boolean
  listen: Listen | null
  thinkingFor: ThinkingFor
  /** Animation frame for 05 / 07 / 08. */
  frame: number
  /** Id of the current /api/steps request family; stale responses are dropped. */
  req: number
  /** Step index when the current F-07 'extra' request was sent (its doneSteps boundary). */
  extraFrom?: number
  /** Active timer tokens. A TICK whose token doesn't match is stale. */
  timers: Record<string, number>
  tick: number
  /** Screen to go back to if the user cancels the system exit dialog. */
  byeReturn: Screen
  /** How the current task's steps are requested: lying = first → rest (sequential, F-10). */
  flow: 'parallel' | 'lying'
  /** F-21 countdown on the sit-up step (04). */
  sitUp: SitUp
  /** Icon animation frame (sit-up person: lying ↔ sitting). */
  iconFrame: number
  /**
   * Celebration → step brightness crossfade (F-05). Set when the next step is
   * already the current screen but the DONE overlay is still fading out.
   * `tick` counts CROSSFADE_STEP_MS steps from 0; `frame` is the last twinkle frame.
   */
  fadeIn: { tick: number; frame: number; label: 'done' | 'nice' } | null
}

export type SitUpPhase = 'wait' | 'count' | 'go' | 'notYet'
export interface SitUp {
  phase: SitUpPhase
  /** 3, 2, 1 while counting. */
  n: number
}

export type RestPurpose = 'plan' | 'extra' | 'oneMore'

export type Action =
  | { type: 'TAP' }
  | { type: 'DOUBLE_TAP' }
  | { type: 'HOLD_START' }
  | { type: 'HOLD_END' }
  | { type: 'SWIPE_UP' }
  | { type: 'SWIPE_DOWN' }
  | { type: 'FOREGROUND' }
  | { type: 'BACKGROUND' }
  | { type: 'EXIT' }
  | { type: 'TICK'; key: string; token: number }
  | { type: 'TRANSCRIPT_PARTIAL'; text: string }
  | { type: 'TRANSCRIPT_FINAL'; text: string; lang: Lang | null }
  | { type: 'TEXT_SUBMIT'; text: string }
  | { type: 'FIRST_READY'; req: number; res: FirstResponse }
  | { type: 'PLAN_READY'; req: number; purpose: RestPurpose; res: RestResponse }
  | { type: 'SAT_UP' }
  | { type: 'POSTURE'; posture: Posture }
  | { type: 'SETTINGS'; settings: Settings; uiLang: Lang }
  | { type: 'RESTORED' }

export type Effect =
  | { type: 'startMic' }
  /** Stop the mic and send the final transcription (final=1). */
  | { type: 'finishMic' }
  /** Stop the mic and drop everything. */
  | { type: 'cancelMic' }
  | { type: 'callFirst'; req: number; body: StepsRequest }
  | { type: 'callRest'; req: number; purpose: RestPurpose; body: StepsRequest }
  | { type: 'timer'; key: string; token: number; ms: number }
  | { type: 'exitDialog' }
  | { type: 'cleanup' }
  /** Force a full page rebuild on the next render (after foreground/restore). */
  | { type: 'rerender' }

export interface Result {
  state: State
  effects: Effect[]
}
