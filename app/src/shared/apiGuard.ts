// Who may use /api through the dev server (vite.config.ts). Pure, so it is unit-tested.

/** "1.2.3.4, 5.6.7.8" → set of addresses. Empty / unset → null (= any private address). */
export function parseAllowList(v: string | undefined): Set<string> | null {
  const ips = (v ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  return ips.length ? new Set(ips) : null
}

function v4(addr: string): string {
  return addr.startsWith('::ffff:') ? addr.slice(7) : addr
}

export function isLoopback(addr: string): boolean {
  const a = v4(addr)
  return a === '::1' || a.startsWith('127.')
}

/** RFC 1918 / link-local / IPv6 ULA and link-local: the home or office Wi-Fi. */
export function isPrivate(addr: string): boolean {
  const a = v4(addr).toLowerCase()
  if (isLoopback(a)) return true
  const m = a.match(/^(\d+)\.(\d+)\.\d+\.\d+$/)
  if (m) {
    const [x, y] = [Number(m[1]), Number(m[2])]
    return x === 10 || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168) || (x === 169 && y === 254)
  }
  return /^f[cd][0-9a-f]{2}:/.test(a) || /^fe[89ab][0-9a-f]:/.test(a)
}

export function apiAllowed(addr: string | undefined, allow: Set<string> | null): boolean {
  if (!addr) return false
  if (isLoopback(addr)) return true
  if (allow) return allow.has(v4(addr))
  return isPrivate(addr)
}
