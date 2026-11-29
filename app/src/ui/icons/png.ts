// Minimal PNG encoder: 4-bit greyscale (16 levels = the G2's 16 greens),
// uncompressed deflate ("stored" blocks). Pure, no canvas, works in tests.
// The SDK/host converts PNG to the glasses' gray4 itself and LZ4-compresses
// the transfer, so we don't compress here.

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function adler32(bytes: Uint8Array): number {
  let a = 1
  let b = 0
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521
    b = (b + a) % 65521
  }
  return ((b << 16) | a) >>> 0
}

function zlibStored(data: Uint8Array): Uint8Array {
  const blocks = Math.max(1, Math.ceil(data.length / 65535))
  const out = new Uint8Array(2 + data.length + blocks * 5 + 4)
  let o = 0
  out[o++] = 0x78
  out[o++] = 0x01
  for (let i = 0; i < blocks; i++) {
    const chunk = data.subarray(i * 65535, Math.min(data.length, (i + 1) * 65535))
    out[o++] = i === blocks - 1 ? 1 : 0
    out[o++] = chunk.length & 0xff
    out[o++] = chunk.length >>> 8
    out[o++] = ~chunk.length & 0xff
    out[o++] = (~chunk.length >>> 8) & 0xff
    out.set(chunk, o)
    o += chunk.length
  }
  const ad = adler32(data)
  out[o++] = ad >>> 24
  out[o++] = (ad >>> 16) & 0xff
  out[o++] = (ad >>> 8) & 0xff
  out[o++] = ad & 0xff
  return out
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const v = new DataView(out.buffer)
  v.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

/** `px` = one level 0–15 per pixel, row-major, w×h. */
export function encodeGray4Png(w: number, h: number, px: ArrayLike<number>): Uint8Array {
  const rowBytes = Math.ceil(w / 2)
  const raw = new Uint8Array(h * (1 + rowBytes))
  for (let y = 0; y < h; y++) {
    const o = y * (1 + rowBytes)
    raw[o] = 0 // filter: none
    for (let x = 0; x < w; x++) {
      const v = Math.max(0, Math.min(15, px[y * w + x] | 0))
      raw[o + 1 + (x >> 1)] |= x & 1 ? v : v << 4
    }
  }
  const ihdr = new Uint8Array(13)
  const v = new DataView(ihdr.buffer)
  v.setUint32(0, w)
  v.setUint32(4, h)
  ihdr[8] = 4 // bit depth
  ihdr[9] = 0 // greyscale
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
  const parts = [sig, chunk('IHDR', ihdr), chunk('IDAT', zlibStored(raw)), chunk('IEND', new Uint8Array(0))]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}
