// The step shown instantly (no AI wait) when IMU says the user is lying down.
// Requirements §14 is still open (lying-only tasks / 3-2-1 countdown) — change only here.
import type { Lang, Step } from './types'

export const SIT_UP: Record<Lang, Step> = {
  en: { text: 'Sit up', smaller: [], estSec: 10 },
  ja: { text: '起き上がる', smaller: [], estSec: 10 },
}

export const SIT_UP_HINT: Record<Lang, string> = {
  en: 'Just sit up. It counts by itself.',
  ja: '起き上がるだけ。自動で数えます。',
}
