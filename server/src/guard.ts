// Abuse guards for a server that holds a paid API key.
// Everything reaches us through the Vite proxy, so there is one client address: limits are global, per route.
// One person speaking sends about one partial transcription a second and a few /api/steps calls per task.

export interface RateLimiter {
  /** True if one more call is allowed now (and counts it). */
  take(now?: number): boolean
}

/** Sliding window: at most `max` calls in any `windowMs`. */
export function createRateLimiter(max: number, windowMs = 60_000): RateLimiter {
  const hits: number[] = []
  return {
    take(now = Date.now()) {
      while (hits.length && hits[0] <= now - windowMs) hits.shift()
      if (hits.length >= max) return false
      hits.push(now)
      return true
    },
  }
}

export const LIMITS_PER_MIN = { steps: 30, transcribe: 120 }

/** 16 kHz · 16-bit · mono, 62 s: a little over the app's 60 s recording cap (audio/transcriber.ts). */
export const MAX_AUDIO_BYTES = 44 + 62 * 16000 * 2
export const MAX_JSON_BYTES = 16 * 1024
