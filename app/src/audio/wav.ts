// PCM s16le mono → WAV (RIFF) bytes. Pure.
export const SAMPLE_RATE = 16000

export function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  let n = 0
  for (const c of chunks) n += c.length
  const out = new Uint8Array(n)
  let o = 0
  for (const c of chunks) {
    out.set(c, o)
    o += c.length
  }
  return out
}

export function encodeWav(pcm: Uint8Array, sampleRate = SAMPLE_RATE): Uint8Array {
  const dataLen = pcm.length - (pcm.length % 2)
  const buf = new Uint8Array(44 + dataLen)
  const v = new DataView(buf.buffer)
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) buf[o + i] = s.charCodeAt(i)
  }
  str(0, 'RIFF')
  v.setUint32(4, 36 + dataLen, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true) // fmt chunk size
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, sampleRate, true)
  v.setUint32(28, sampleRate * 2, true) // byte rate
  v.setUint16(32, 2, true) // block align
  v.setUint16(34, 16, true) // bits
  str(36, 'data')
  v.setUint32(40, dataLen, true)
  buf.set(pcm.subarray(0, dataLen), 44)
  return buf
}

/** RMS of s16le samples, 0–1 (debug panel mic level). */
export function rms(pcm: Uint8Array): number {
  const n = Math.floor(pcm.length / 2)
  if (!n) return 0
  const v = new DataView(pcm.buffer, pcm.byteOffset, n * 2)
  let sum = 0
  for (let i = 0; i < n; i++) {
    const x = v.getInt16(i * 2, true) / 32768
    sum += x * x
  }
  return Math.sqrt(sum / n)
}
