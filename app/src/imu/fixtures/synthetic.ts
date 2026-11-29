// Synthetic IMU logs for tests. Deterministic (seeded). Like the real G2, the simulated sensor has +z up
// while upright; "tilt" is the head's angle from upright (0 = upright, ~90 = lying), "phi" the
// direction of the tilt (0 = onto the back, 90 = onto the side).
import type { ImuSample } from '../../shared/types'

type Range = number | readonly [number, number]
export interface Segment {
  ms: number
  tilt: Range
  phi?: Range
  /** Slow head movement amplitude (deg). */
  wobbleDeg?: number
}

export interface GenOptions {
  /** Report rate. Real G2: ImuReportPace.P100 ~ 10 Hz. */
  hz?: number
  seed?: number
  /** Per-axis gaussian noise as a fraction of |g| (gravity) or x 57 deg (angles). */
  noise?: number
  /** Gravity magnitude in the sensor's unit (1 = g, 9.8 = m/s^2, 16384 = raw counts). */
  scale?: number
  mode?: 'gravity' | 'angles'
  /** Probability per sample of a large random spike. */
  spikeProb?: number
  /** Probability per sample of the sample being dropped. */
  dropProb?: number
  t0?: number
}

export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const lerp = (r: Range, k: number) => (typeof r === 'number' ? r : r[0] + (r[1] - r[0]) * k)
const DEG = Math.PI / 180

export function generate(segments: readonly Segment[], o: GenOptions = {}): ImuSample[] {
  const hz = o.hz ?? 10
  const rand = rng(o.seed ?? 1)
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand())
  const scale = o.scale ?? 1
  const noise = o.noise ?? 0.02
  const dt = 1000 / hz
  const ph1 = rand() * 6.28
  const ph2 = rand() * 6.28
  const out: ImuSample[] = []
  let t = o.t0 ?? 0
  let yaw = 120
  for (const seg of segments) {
    const end = t + seg.ms
    const start = t
    for (; t < end; t += dt) {
      const k = (t - start) / seg.ms
      const w = seg.wobbleDeg ?? 0
      const tilt = lerp(seg.tilt, k) + w * (0.6 * Math.sin(t / 2300 + ph1) + 0.4 * Math.sin(t / 700 + ph2))
      const phi = lerp(seg.phi ?? 0, k)
      yaw += gauss() * 0.5
      if (o.dropProb && rand() < o.dropProb) continue
      const ts = Math.round(t)
      if (o.mode === 'angles') {
        const n = noise * 57
        out.push({ t: ts, x: tilt * Math.cos(phi * DEG) + gauss() * n, y: tilt * Math.sin(phi * DEG) + gauss() * n, z: yaw })
        continue
      }
      const th = tilt * DEG
      const p = phi * DEG
      let x = Math.sin(th) * Math.cos(p) + gauss() * noise
      let y = Math.sin(th) * Math.sin(p) + gauss() * noise
      let z = Math.cos(th) + gauss() * noise
      if (o.spikeProb && rand() < o.spikeProb) {
        x = (rand() - 0.5) * 6
        y = (rand() - 0.5) * 6
        z = (rand() - 0.5) * 6
      }
      out.push({ t: ts, x: x * scale, y: y * scale, z: z * scale })
    }
  }
  return out
}

/** Lying 20 s -> sit up over 1.5 s -> upright (looking around) 10 s. */
export const sitUpAndHold = (o: GenOptions = {}) =>
  generate(
    [
      { ms: 20000, tilt: 85, wobbleDeg: 5 },
      { ms: 1500, tilt: [85, 10] },
      { ms: 10000, tilt: 10, wobbleDeg: 8 },
    ],
    o,
  )

/** Lying -> sit up held 0.5 s -> lie back. Upright is held well under holdMs. */
export const briefSitUp = (o: GenOptions = {}) =>
  generate(
    [
      { ms: 20000, tilt: 85, wobbleDeg: 5 },
      { ms: 1000, tilt: [85, 10] },
      { ms: 500, tilt: 10 },
      { ms: 1000, tilt: [10, 85] },
      { ms: 20000, tilt: 85, wobbleDeg: 5 },
    ],
    o,
  )

/** Two full cycles: lie -> sit -> lie -> sit. Expect exactly two satUps. */
export const twoCycles = (o: GenOptions = {}) =>
  generate(
    [
      { ms: 10000, tilt: 85, wobbleDeg: 4 },
      { ms: 1500, tilt: [85, 10] },
      { ms: 6000, tilt: 10, wobbleDeg: 6 },
      { ms: 1500, tilt: [10, 85] },
      { ms: 10000, tilt: 85, wobbleDeg: 4 },
      { ms: 1500, tilt: [85, 10] },
      { ms: 6000, tilt: 10, wobbleDeg: 6 },
      { ms: 1500, tilt: [10, 40] }, // lean back on the sofa: between the thresholds
      { ms: 8000, tilt: 40, wobbleDeg: 3 },
    ],
    o,
  )

/**
 * 10 minutes lying with a phone: small scrolling jitter, head propped on a pillow (up to ~50 deg
 * from upright), rolling onto the side and back, glancing up for a few seconds. Never sits up.
 */
export function lyingWithPhone(o: GenOptions = {}, minutes = 10): ImuSample[] {
  const rand = rng((o.seed ?? 1) * 7919)
  const segs: Segment[] = []
  let total = 0
  let tilt = 80
  let phi = 0
  while (total < minutes * 60000) {
    const r = rand()
    let next: Segment
    if (r < 0.15) {
      // glance up / prop head higher for a few seconds. Real lying-phone peak: z 0.52 (59 deg);
      // this goes to 50-58 deg (z 0.53-0.64), just short of the 41 deg upright threshold's margin.
      const up = 50 + rand() * 8
      segs.push({ ms: 800, tilt: [tilt, up], phi })
      next = { ms: 2000 + rand() * 4000, tilt: up, phi, wobbleDeg: 3 }
      segs.push(next)
      segs.push({ ms: 800, tilt: [up, tilt], phi })
      total += 1600 + next.ms
      continue
    }
    if (r < 0.3) {
      // roll onto the side or back
      const nphi = phi === 0 ? (rand() < 0.5 ? 90 : -90) : 0
      const ntilt = nphi === 0 ? 70 + rand() * 20 : 85 + rand() * 10
      next = { ms: 1500, tilt: [tilt, ntilt], phi: [phi, nphi] }
      phi = nphi
      tilt = ntilt
    } else {
      // scrolling: small jitters around a slowly drifting head angle
      const ntilt = Math.max(55, Math.min(95, tilt + (rand() - 0.5) * 20))
      next = { ms: 10000 + rand() * 30000, tilt: [tilt, ntilt], phi, wobbleDeg: 4 }
      tilt = ntilt
    }
    segs.push(next)
    total += next.ms
  }
  return generate(segs, { noise: 0.04, ...o })
}
