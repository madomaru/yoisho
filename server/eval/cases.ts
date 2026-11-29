// 15 use cases from requirements §11. English (Japanese is checked only for the 5 priority cases, with --ja).
import type { Posture } from '../src/types.ts'

export interface EvalCase {
  id: string
  priority: boolean
  posture: Posture
  task: string
  taskJa?: string
}

export const CASES: EvalCase[] = [
  // Priority 5 (shown in the video and description)
  { id: 'trip', priority: true, posture: 'lying', task: 'I need to pack for my business trip tomorrow', taskJa: '明日の出張の荷造りをしないと' },
  { id: 'go-out', priority: true, posture: 'upright', task: 'I have to get ready to leave for an important meeting', taskJa: '大事な打ち合わせに出かける準備をしないと' },
  { id: 'resume', priority: true, posture: 'lying', task: "I want to get back to the model kit I haven't touched in weeks", taskJa: '何週間も止まってるプラモデルの続きをやりたい' },
  { id: 'dishes', priority: true, posture: 'upright', task: 'I should wash the dishes', taskJa: '皿洗いしないと' },
  { id: 'room', priority: true, posture: 'lying', task: 'My room is a mess, I need to clean it', taskJa: '部屋が散らかってるから掃除しないと' },
  // Normal 10
  { id: 'laundry', priority: false, posture: 'upright', task: 'Fold the laundry' },
  { id: 'trash', priority: false, posture: 'lying', task: 'Take out the trash' },
  { id: 'gym', priority: false, posture: 'upright', task: 'Go to the gym' },
  { id: 'bath', priority: false, posture: 'lying', task: 'I need to take a bath' },
  { id: 'reply', priority: false, posture: 'upright', task: "Reply to that message I've been avoiding" },
  { id: 'paperwork', priority: false, posture: 'unknown', task: 'Submit the paperwork for my tax refund' },
  { id: 'article', priority: false, posture: 'upright', task: 'Start writing my blog article' },
  { id: 'study', priority: false, posture: 'lying', task: 'Start studying for my exam' },
  { id: 'shopping', priority: false, posture: 'unknown', task: 'Go out grocery shopping' },
  { id: 'bed', priority: false, posture: 'upright', task: 'Get ready for bed' },
]
