// Replay IMU logs through the detector (tests and threshold tuning).
import type { ImuSample, PostureEvent } from '../shared/types'
import { createSitUpDetector, type DetectorConfig, type ImuMode } from './detector'

export type LoggedSample = ImuSample & { mark?: string }

export interface ReplayResult {
  events: PostureEvent[]
  satUps: Extract<PostureEvent, { type: 'satUp' }>[]
  mode: ImuMode | null
}

export function replay(samples: readonly ImuSample[], cfg: Partial<DetectorConfig> = {}): ReplayResult {
  const d = createSitUpDetector(cfg)
  const events: PostureEvent[] = []
  for (const s of samples) events.push(...d.push(s))
  const satUps = events.filter((e): e is Extract<PostureEvent, { type: 'satUp' }> => e.type === 'satUp')
  return { events, satUps, mode: d.mode() }
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/**
 * Parse a device log. Accepts either
 * - a JSON array of samples (createImuRecorder().toJSON()), or
 * - the probe's JSONL (`probe/logs/<session>.jsonl`): records with kind 'imu', t, x, y, z, mark.
 * Missing x / y / z (protobuf omits zeros) become 0.
 */
export function parseLog(text: string): LoggedSample[] {
  const trimmed = text.trim()
  let records: unknown[]
  if (trimmed.startsWith('[')) records = JSON.parse(trimmed) as unknown[]
  else records = trimmed.split('\n').filter(Boolean).map(l => JSON.parse(l) as unknown)
  const out: LoggedSample[] = []
  for (const r of records) {
    if (!r || typeof r !== 'object') continue
    const o = r as Record<string, unknown>
    if (o.kind !== undefined && o.kind !== 'imu') continue
    const s: LoggedSample = { t: num(o.t), x: num(o.x), y: num(o.y), z: num(o.z) }
    if (typeof o.mark === 'string') s.mark = o.mark
    out.push(s)
  }
  return out
}
