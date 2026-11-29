// Shared contracts. Source of truth: docs/interfaces.md. server/src/types.ts mirrors this file.

export type Lang = 'en' | 'ja'
export type Posture = 'lying' | 'upright' | 'unknown'

export interface Step {
  /** One short line that fits the glasses (EN <= 30 chars, JA <= 16 chars). */
  text: string
  /** Finer-grained split of this step (F-08). 2-3 items, or [] when none. */
  smaller: string[]
}

export type PlanSource = 'ai' | 'mock' | 'fallback'

export interface StepPlan {
  title: string
  why: string
  lang: Lang
  steps: Step[]
  source: PlanSource
}

export interface TranscribeResponse {
  text: string
  lang: Lang | null
  final: boolean
  seq: number
  ms: number
}

export interface StepsRequest {
  part: 'first' | 'rest'
  task: string
  posture: Posture
  lang: Lang | 'auto'
  firstFixed?: string
  extra?: string
  doneSteps?: string[]
}

export interface FirstResponse {
  title: string
  why: string
  lang: Lang
  first: Step
  source: PlanSource
  ms: number
}

export type RestResponse = StepPlan & { ms: number }

export interface ImuSample {
  t: number
  x: number
  y: number
  z: number
}

export type PostureEvent =
  | { type: 'posture'; posture: Posture; t: number }
  | { type: 'satUp'; t: number; heldMs: number }
