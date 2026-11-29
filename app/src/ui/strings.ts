// Fixed UI strings (F-19: follow the language setting; steps follow the spoken language).
// Allowed symbols only: ■ □ · + * ★ ◆ ▶ ↑ ↓ (no ✦, no emoji).
import type { Lang } from '../shared/types'

export const STR = {
  en: {
    brand: 'YOISHO',
    hintIdle: 'hold: talk     double-tap: exit',
    hintListening: 'tap: send     ↓ cancel',
    hintSending: 'sending...',
    hintSitUp: '(sit up)     ↓ smaller     double-tap: exit',
    hintStep: 'tap: done     ↓ smaller     ↑ undo',
    hintOneMore: 'tap: one more     hold: tell me     double-tap: done',
    hintThinking: 'double-tap: exit',
    listening: 'Listening...',
    thinkingFirst: 'Finding your first tiny step...',
    thinkingNext: 'Finding your next tiny step...',
    thinkingOneMore: 'Finding one more tiny step...',
    dots: '·  ·  ·',
    didntHear: "Didn't catch that.\nHold and try again.",
    bye: 'Nice work today.\nYou got off the couch.',
    oneMore: "You've got it from here?\nWant one more step? Just ask.",
    why: 'why: ',
    smaller: (i: number, n: number) => `↓ smaller  (${i} of ${n})`,
    undone: '↑ undone. Back to this step.',
    done: 'DONE!',
    nice: 'NICE YOISHO!',
    rolling: 'ROLLING!',
  },
  ja: {
    brand: 'YOISHO',
    hintIdle: '長押し: 話す     2回押し: 終わる',
    hintListening: 'タップ: 送る     ↓ やめる',
    hintSending: '送っています...',
    hintSitUp: '(起き上がる)     ↓ 小さく     2回押し: 終わる',
    hintStep: 'タップ: できた     ↓ 小さく     ↑ 戻す',
    hintOneMore: 'タップ: もう一歩     長押し: 話す     2回押し: 終わる',
    hintThinking: '2回押し: 終わる',
    listening: '聞いています...',
    thinkingFirst: '最初の小さな一歩を考え中...',
    thinkingNext: '次の小さな一歩を考え中...',
    thinkingOneMore: 'もう一歩を考え中...',
    dots: '·  ·  ·',
    didntHear: '聞き取れませんでした。\n長押しして、もう一度どうぞ。',
    bye: '今日はここまで。\nソファから立てましたね。',
    oneMore: 'あとは自分でいけそう？\nもう一歩ほしければ、どうぞ。',
    why: 'なぜ: ',
    smaller: (i: number, n: number) => `↓ 小さく  (${i} / ${n})`,
    undone: '↑ 取り消しました。この歩に戻ります。',
    done: 'できた！',
    nice: 'NICE YOISHO!',
    rolling: 'のってきた！',
  },
} satisfies Record<Lang, Record<string, unknown>>

export type Strings = (typeof STR)['en']
export const S = (lang: Lang): Strings => STR[lang]
