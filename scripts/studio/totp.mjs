// Pure node:crypto authentication helpers: scrypt passwords & RFC 6238 TOTP (SHA-1, 6 digits, 30s).
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function generateBase32Secret(byteLength = 20) {
  const bytes = randomBytes(byteLength)
  let bits = 0
  let value = 0
  let output = ''
  for (const byte of bytes) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  return output
}

export function decodeBase32(secret) {
  const clean = String(secret).toUpperCase().replace(/[^A-Z2-7]/g, '')
  let bits = 0
  let value = 0
  const out = []
  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char)
    if (idx === -1) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

export function totpCode(secret, timeMs = Date.now(), period = 30, digits = 6) {
  const key = decodeBase32(secret)
  const counter = BigInt(Math.floor(timeMs / 1000 / period))
  const buf = Buffer.alloc(8)
  buf.writeBigUInt64BE(counter)
  const digest = createHmac('sha1', key).update(buf).digest()
  const offset = digest[digest.length - 1] & 0x0f
  const bin =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff)
  return String(bin % 10 ** digits).padStart(digits, '0')
}

export function verifyTotp(secret, input, timeMs = Date.now(), window = 1) {
  const candidate = String(input || '').replace(/\s+/g, '')
  if (!/^\d{6}$/.test(candidate)) return false
  const candBuf = Buffer.from(candidate, 'utf8')
  for (let step = -window; step <= window; step++) {
    const expected = Buffer.from(totpCode(secret, timeMs + step * 30_000), 'utf8')
    if (timingSafeEqual(candBuf, expected)) return true
  }
  return false
}

export function otpauthUri({ issuer = 'Poliglotta', email, secret }) {
  const label = encodeURIComponent(`${issuer}:${email}`)
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  })
  return `otpauth://totp/${label}?${params.toString()}`
}

export function generatePassword(length = 20) {
  return randomBytes(Math.ceil((length * 3) / 4)).toString('base64url').slice(0, length)
}

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false
  const [salt, expectedHex] = stored.split(':')
  if (!salt || !expectedHex) return false
  const derived = scryptSync(password, salt, 64)
  const expected = Buffer.from(expectedHex, 'hex')
  if (derived.length !== expected.length) return false
  return timingSafeEqual(derived, expected)
}
