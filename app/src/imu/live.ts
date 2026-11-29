// Thin adapter between the Even Hub bridge and the detector (docs/interfaces.md §3).
import { ImuReportPace, OsEventTypeList } from '@evenrealities/even_hub_sdk'
import type { EvenAppBridge, EvenHubEvent } from '@evenrealities/even_hub_sdk'
import type { ImuSample } from '../shared/types'

type ImuBridge = Pick<EvenAppBridge, 'imuControl'>

/** P100 = ~10 samples/s on the real G2 (median interval 91 ms). */
export function startImu(bridge: ImuBridge, pace: ImuReportPace = ImuReportPace.P100): Promise<boolean> {
  return bridge.imuControl(true, pace)
}

export function stopImu(bridge: ImuBridge): Promise<boolean> {
  return bridge.imuControl(false)
}

/**
 * Pull an IMU sample out of a bridge event, or null if it is not one.
 * Protobuf omits zero-valued fields, so a missing x / y / z means 0.
 */
export function sampleFromEvent(event: EvenHubEvent, t: number = performance.now()): ImuSample | null {
  const sys = event.sysEvent
  if (!sys || sys.eventType !== OsEventTypeList.IMU_DATA_REPORT) return null
  const d: { x?: number; y?: number; z?: number } = sys.imuData ?? {}
  return { t, x: d.x ?? 0, y: d.y ?? 0, z: d.z ?? 0 }
}

export interface ImuRecorder {
  add(s: ImuSample, mark?: string): void
  samples(): (ImuSample & { mark?: string })[]
  clear(): void
  toJSON(): string
  /** Browser only: save the buffer as a JSON file (device logging for threshold tuning). */
  download(filename?: string): void
}

/** Ring buffer of raw samples. ~20 min at 10 Hz by default. N-06: stays on the device unless downloaded. */
export function createImuRecorder(max = 12000): ImuRecorder {
  let buf: (ImuSample & { mark?: string })[] = []
  const rec: ImuRecorder = {
    add(s, mark) {
      buf.push(mark === undefined ? { ...s } : { ...s, mark })
      if (buf.length > max) buf = buf.slice(buf.length - max)
    },
    samples: () => buf.slice(),
    clear() {
      buf = []
    },
    toJSON: () => JSON.stringify(buf),
    download(filename = `imu-${new Date().toISOString().replace(/[:.]/g, '-')}.json`) {
      const url = URL.createObjectURL(new Blob([rec.toJSON()], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    },
  }
  return rec
}
