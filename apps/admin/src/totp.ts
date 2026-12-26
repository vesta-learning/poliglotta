/**
 * Pure WebCrypto RFC 6238 TOTP (HMAC-SHA1, 6 digits, 30s period).
 * Runs identically in Cloudflare Workers and Node 24 without node:crypto.
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function generateBase32Secret(byteLength = 20): string {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  let bits = 0
  let value = 0
  let out = ''
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i]!
    bits += 8
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  }
  return out
}

export function decodeBase32(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '')
  let bits = 0
  let value = 0
  const out: number[] = []
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]!)
    if (idx === -1) throw new Error('Invalid base32 secret')
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return new Uint8Array(out)
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

export async function totpCodeWebCrypto(
  secret: string,
  timeMs = Date.now(),
  period = 30,
  digits = 6,
): Promise<string> {
  const keyBytes = decodeBase32(secret)
  const counter = Math.floor(timeMs / 1000 / period)
  const counterBuf = new ArrayBuffer(8)
  const view = new DataView(counterBuf)
  view.setUint32(0, Math.floor(counter / 0x100000000), false)
  view.setUint32(4, counter >>> 0, false)

  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes.buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  )
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, counterBuf))
  const offset = sig[sig.length - 1]! & 0x0f
  const binary =
    ((sig[offset]! & 0x7f) << 24) |
    ((sig[offset + 1]! & 0xff) << 16) |
    ((sig[offset + 2]! & 0xff) << 8) |
    (sig[offset + 3]! & 0xff)
  return String(binary % 10 ** digits).padStart(digits, '0')
}

export async function verifyTotpWebCrypto(
  secret: string,
  code: string,
  opts: {
    timeMs?: number
    window?: number
    period?: number
    digits?: number
    lastStep?: number | null
  } = {},
): Promise<{ valid: boolean; step?: number }> {
  const digits = opts.digits ?? 6
  const period = opts.period ?? 30
  const windowSize = opts.window ?? 1
  const timeMs = opts.timeMs ?? Date.now()
  const cleanCode = String(code ?? '').replace(/\s+/g, '')
  if (!new RegExp(`^[0-9]{${digits}}$`).test(cleanCode)) {
    return { valid: false }
  }
  const baseStep = Math.floor(timeMs / 1000 / period)
  for (let delta = -windowSize; delta <= windowSize; delta++) {
    const step = baseStep + delta
    if (opts.lastStep !== undefined && opts.lastStep !== null && step <= opts.lastStep) {
      continue
    }
    const candidate = await totpCodeWebCrypto(secret, step * period * 1000, period, digits)
    if (constantTimeEqual(candidate, cleanCode)) {
      return { valid: true, step }
    }
  }
  return { valid: false }
}

export function buildOtpAuthUri({
  accountName,
  secret,
  issuer = 'Poliglotta',
}: {
  accountName: string
  secret: string
  issuer?: string
}): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(accountName)}`
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  })
  return `otpauth://totp/${label}?${params.toString()}`
}
