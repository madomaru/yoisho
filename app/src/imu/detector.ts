// Sit-up detector (F-09 / F-12). Pure: time comes from the samples, so logs can be replayed in tests.
// Contract: docs/interfaces.md §3.
//
// The G2 IMU's units and axes are undocumented, so the detector is unit-agnostic:
// - mode 'gravity': (x, y, z) is treated as an accelerometer-like gravity vector and normalized.
// - mode 'angles':  (x, y, z) is treated as Euler angles in degrees (pitch / roll / yaw) and
//                   turned into the equivalent gravity direction.
// - mode 'auto':    decided from the first few samples (see detectMode).
// Posture is the angle between the low-pass-filtered direction and an "upright reference".
import type { ImuSample, Posture, PostureEvent } from '../shared/types'

export type Axis = '+x' | '-x' | '+y' | '-y' | '+z' | '-z'
export type Vec3 = readonly [number, number, number]
export type ImuMode = 'gravity' | 'angles'
type Field = 'x' | 'y' | 'z'

export interface DetectorConfig {
  [k: string]: unknown
  /** Upright must be held this long (ms) before satUp. Requirement: 2-3 s. */
  holdMs: number
  /** No sample for longer than this (ms) -> posture 'unknown' (N-04). */
  gapMs: number
  /** How to read (x, y, z). 'auto' decides from the first `autoDetectSamples` samples. 要実機確認 */
  mode: ImuMode | 'auto'
  autoDetectSamples: number
  /**
   * Gravity mode: the axis (or an explicit vector) that gravity points along while sitting / standing.
   * 'auto' = calibrate: the first stable direction is taken as "lying", moving far away from it is
   * "upright", and the direction at the first satUp becomes the upright reference from then on.
   * 要実機確認
   */
  uprightAxis: Axis | Vec3 | 'auto'
  /** Angles mode: which field is pitch / roll, and their values while upright (degrees). 要実機確認 */
  pitchField: Field
  rollField: Field
  uprightPitchDeg: number
  uprightRollDeg: number
  /** Tilt from the upright reference at or below which we say upright. 要実機確認 */
  uprightMaxDeg: number
  /** Tilt at or above which we say lying. Between the two = keep the previous state (hysteresis). 要実機確認 */
  lyingMinDeg: number
  /** Low-pass filter time constant (ms). */
  filterTauMs: number
  /** A new posture must persist this long (ms) before it is reported. */
  stableMs: number
  /** 'auto' calibration: direction counts as stable if it stays within this angle for stableMs. */
  calibStableDeg: number
  /** 'auto' calibration: tilt from the lying reference that counts as upright / as lying again. */
  calibAwayMinDeg: number
  calibBackMaxDeg: number
}

// All thresholds and axes below are placeholders until real-device logs exist (docs/device-findings.md). 要実機確認
export const DEFAULT_CONFIG: DetectorConfig = {
  holdMs: 2500,
  gapMs: 3000,
  mode: 'auto', // 要実機確認
  autoDetectSamples: 10,
  uprightAxis: '+y', // 要実機確認
  pitchField: 'x', // 要実機確認
  rollField: 'y', // 要実機確認
  uprightPitchDeg: 0, // 要実機確認
  uprightRollDeg: 0, // 要実機確認
  uprightMaxDeg: 35, // 要実機確認
  lyingMinDeg: 55, // 要実機確認
  filterTauMs: 250,
  stableMs: 500,
  calibStableDeg: 8,
  calibAwayMinDeg: 50,
  calibBackMaxDeg: 30,
}

export interface SitUpDetector {
  push(s: ImuSample): PostureEvent[]
  /** Current posture. Pass `now` to also apply the gap rule without a new sample. */
  posture(now?: number): Posture
  /** Call on a timer (e.g. every 1 s) so a stopped stream turns into 'unknown'. Extension to §3. */
  tick(now: number): PostureEvent[]
  reset(): void
  /** Which way (x, y, z) is being read; null until auto-detected. */
  mode(): ImuMode | null
}

const DEG = Math.PI / 180
const norm = (v: Vec3): Vec3 | null => {
  const m = Math.hypot(v[0], v[1], v[2])
  return m > 0 && Number.isFinite(m) ? [v[0] / m, v[1] / m, v[2] / m] : null
}
export const angleDeg = (a: Vec3, b: Vec3): number =>
  Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / DEG

const AXES: Record<Axis, Vec3> = {
  '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0], '+z': [0, 0, 1], '-z': [0, 0, -1],
}

/** Pitch / roll (degrees) -> gravity direction. Tilt from (0,0,1) is acos(cos p * cos r). */
export function anglesToVec(pitchDeg: number, rollDeg: number): Vec3 {
  const p = pitchDeg * DEG
  const r = rollDeg * DEG
  return [-Math.sin(p), Math.cos(p) * Math.sin(r), Math.cos(p) * Math.cos(r)]
}

/**
 * Heuristic: gravity vectors have a near-constant magnitude in a familiar unit
 * (~1 g, ~9.8 m/s^2, or raw counts > 360); anything else is assumed to be Euler angles in degrees.
 */
export function detectMode(samples: readonly ImuSample[]): ImuMode {
  const mags = samples.map(s => Math.hypot(s.x, s.y, s.z)).sort((a, b) => a - b)
  const med = mags[Math.floor(mags.length / 2)] ?? 0
  const maxAbs = Math.max(0, ...samples.map(s => Math.max(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z))))
  if (maxAbs > 360) return 'gravity'
  if ((med >= 0.6 && med <= 1.4) || (med >= 6 && med <= 13.5)) return 'gravity'
  return 'angles'
}

export function createSitUpDetector(cfg: Partial<DetectorConfig> = {}): SitUpDetector {
  const c: DetectorConfig = { ...DEFAULT_CONFIG, ...cfg }

  let mode: ImuMode | null
  let probe: ImuSample[]
  let posture: Posture
  let lastT: number | null
  let filt: Vec3 | null
  let filtT: number
  let cand: 'lying' | 'upright' | null
  let candSince: number
  let armed: boolean // a lying posture was seen since the last satUp
  let uprightRef: Vec3 | null
  let lyingRef: Vec3 | null
  let stableDir: Vec3 | null
  let stableSince: number

  function initialUprightRef(m: ImuMode): Vec3 | null {
    if (c.uprightAxis === 'auto') return null
    if (m === 'angles') return anglesToVec(c.uprightPitchDeg, c.uprightRollDeg)
    return typeof c.uprightAxis === 'string' ? AXES[c.uprightAxis] : norm(c.uprightAxis)
  }

  function resetSignal() {
    filt = null
    filtT = 0
    cand = null
    candSince = 0
    stableDir = null
    stableSince = 0
  }

  function reset() {
    mode = c.mode === 'auto' ? null : c.mode
    probe = []
    posture = 'unknown'
    lastT = null
    armed = false
    lyingRef = null
    uprightRef = mode ? initialUprightRef(mode) : null
    resetSignal()
  }
  reset()

  function setPosture(p: Posture, t: number, out: PostureEvent[]) {
    if (p === posture) return
    posture = p
    out.push({ type: 'posture', posture: p, t })
  }

  function toUnit(s: ImuSample, m: ImuMode): Vec3 | null {
    if (m === 'angles') return anglesToVec(s[c.pitchField], s[c.rollField])
    return norm([s.x, s.y, s.z])
  }

  function isStable(v: Vec3, t: number): boolean {
    if (!stableDir || angleDeg(v, stableDir) > c.calibStableDeg) {
      stableDir = v
      stableSince = t
    }
    return t - stableSince >= c.stableMs
  }

  function process(s: ImuSample, m: ImuMode, out: PostureEvent[]) {
    const v = toUnit(s, m)
    if (!v) return // all-zero / NaN sample: nothing to classify
    const dt = s.t - filtT
    if (!filt || dt <= 0) filt = filt ?? v
    else {
      const a = 1 - Math.exp(-dt / c.filterTauMs)
      filt = norm([filt[0] + a * (v[0] - filt[0]), filt[1] + a * (v[1] - filt[1]), filt[2] + a * (v[2] - filt[2])]) ?? v
    }
    filtT = s.t
    const t = s.t
    const f = filt

    let raw: 'lying' | 'upright' | null
    if (uprightRef) {
      const tilt = angleDeg(f, uprightRef)
      raw = tilt <= c.uprightMaxDeg ? 'upright' : tilt >= c.lyingMinDeg ? 'lying' : null
      if (raw === null && cand === null) raw = tilt < (c.uprightMaxDeg + c.lyingMinDeg) / 2 ? 'upright' : 'lying'
    } else if (!lyingRef) {
      if (!isStable(f, t)) return
      lyingRef = f // 'auto' calibration: assume the app starts while lying
      raw = 'lying'
    } else {
      const away = angleDeg(f, lyingRef)
      raw = away >= c.calibAwayMinDeg ? 'upright' : away <= c.calibBackMaxDeg ? 'lying' : null
      if (raw === null && cand === null) raw = 'lying'
    }

    if (raw !== null && raw !== cand) {
      cand = raw
      candSince = t
    }
    if (cand && t - candSince >= c.stableMs) setPosture(cand, t, out)
    if (posture === 'lying') armed = true

    if (armed && cand === 'upright' && t - candSince >= c.holdMs) {
      out.push({ type: 'satUp', t, heldMs: t - candSince })
      armed = false
      if (!uprightRef) {
        uprightRef = f // calibrated: from now on judge against the learned upright direction
        lyingRef = null
      }
    }
  }

  function gapCheck(now: number, out: PostureEvent[]) {
    if (lastT !== null && now - lastT > c.gapMs) {
      resetSignal()
      setPosture('unknown', now, out)
    }
  }

  return {
    push(s) {
      const out: PostureEvent[] = []
      gapCheck(s.t, out)
      lastT = Math.max(lastT ?? s.t, s.t)
      if (mode === null) {
        probe.push(s)
        if (probe.length < c.autoDetectSamples) return out
        mode = detectMode(probe)
        uprightRef = initialUprightRef(mode)
        for (const b of probe) process(b, mode, out)
        probe = []
        return out
      }
      process(s, mode, out)
      return out
    },
    posture(now) {
      if (now !== undefined && (lastT === null || now - lastT > c.gapMs)) return 'unknown'
      return posture
    },
    tick(now) {
      const out: PostureEvent[] = []
      gapCheck(now, out)
      return out
    },
    reset,
    mode: () => mode,
  }
}

/** F-12: while the IMU says we are lying (and auto detection is on), ring / temple taps are ignored. */
export function shouldIgnoreTap(posture: Posture, autoDetectOn: boolean): boolean {
  return autoDetectOn && posture === 'lying'
}
