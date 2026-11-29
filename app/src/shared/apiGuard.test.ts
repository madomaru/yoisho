import { describe, expect, test } from 'vitest'
import { apiAllowed, isPrivate, parseAllowList } from './apiGuard'

describe('api guard (dev server /api)', () => {
  test('this Mac and the home Wi-Fi are allowed by default', () => {
    for (const a of ['127.0.0.1', '::1', '::ffff:127.0.0.1', '192.168.1.20', '::ffff:192.168.0.5', '10.0.0.3', '172.20.1.1'])
      expect(apiAllowed(a, null)).toBe(true)
  })
  test('public addresses (a tunnel, a forwarded port) are refused', () => {
    for (const a of ['8.8.8.8', '::ffff:203.0.113.9', '172.32.0.1', '2001:db8::1', undefined])
      expect(apiAllowed(a, null)).toBe(false)
  })
  test('with YOISHO_ALLOW_IPS only the listed phone (and this Mac) may call', () => {
    const allow = parseAllowList(' 192.168.1.42 , ')
    expect(apiAllowed('::ffff:192.168.1.42', allow)).toBe(true)
    expect(apiAllowed('127.0.0.1', allow)).toBe(true)
    expect(apiAllowed('192.168.1.43', allow)).toBe(false)
  })
  test('empty allow list means default', () => {
    expect(parseAllowList('')).toBeNull()
    expect(isPrivate('fd12:3456::1')).toBe(true)
  })
})
