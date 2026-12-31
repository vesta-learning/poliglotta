/**
 * Pure WebCrypto helpers for defense-in-depth storage of private database credentials:
 * - Session token digests stored in `sessioni.token` (`sha256:<hex>`).
 * - Optional AES-256-GCM encryption at rest for `user_totp.secret` (`enc:v1:<iv>:<ciphertext>`).
 * Zero external dependencies — works natively on Cloudflare Workers and Node 24+.
 */
import { sha256Hex } from './lib/http.ts'

export const SESSION_TOKEN_PREFIX = 'sha256:'
export const TOTP_ENC_PREFIX = 'enc:v1:'

export class TotpKeyUnavailableError extends Error {
  constructor(message = 'TOTP encryption key is required to decrypt stored secret') {
    super(message)
    this.name = 'TotpKeyUnavailableError'
  }
}

export class TotpDecryptError extends Error {
  constructor(message = 'Unable to decrypt stored TOTP secret') {
    super(message)
    this.name = 'TotpDecryptError'
  }
}

export function isHashedSessionToken(stored: string): boolean {
  return typeof stored === 'string' && stored.startsWith(SESSION_TOKEN_PREFIX)
}

export async function hashSessionToken(rawToken: string): Promise<string> {
  return `${SESSION_TOKEN_PREFIX}${await sha256Hex(rawToken)}`
}

export function isEncryptedTotpSecret(stored: string): boolean {
  return typeof stored === 'string' && stored.startsWith(TOTP_ENC_PREFIX)
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]!)
  }
  return btoa(bin)
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i)
  }
  return bytes
}

async function deriveTotpAesKey(keyMaterial: string): Promise<CryptoKey> {
  const raw = new TextEncoder().encode(keyMaterial)
  const digest = await crypto.subtle.digest('SHA-256', raw)
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
}

export async function encryptTotpSecret(plaintext: string, keyMaterial?: string): Promise<string> {
  const key = keyMaterial?.trim()
  if (!key) return plaintext
  const aesKey = await deriveTotpAesKey(key)
  const iv = new Uint8Array(12)
  crypto.getRandomValues(iv)
  const encoded = new TextEncoder().encode(plaintext)
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    aesKey,
    encoded.buffer as ArrayBuffer,
  )
  return `${TOTP_ENC_PREFIX}${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(cipherBuffer))}`
}

export async function decryptTotpSecret(stored: string, keyMaterial?: string): Promise<string> {
  if (!isEncryptedTotpSecret(stored)) return stored
  const key = keyMaterial?.trim()
  if (!key) throw new TotpKeyUnavailableError()
  const rest = stored.slice(TOTP_ENC_PREFIX.length)
  const sep = rest.indexOf(':')
  if (sep <= 0) throw new TotpDecryptError('Malformed encrypted TOTP secret')
  try {
    const iv = base64ToBytes(rest.slice(0, sep))
    const ciphertext = base64ToBytes(rest.slice(sep + 1))
    if (iv.length !== 12 || ciphertext.length === 0) {
      throw new TotpDecryptError('Invalid encrypted TOTP secret parameters')
    }
    const aesKey = await deriveTotpAesKey(key)
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      aesKey,
      ciphertext.buffer as ArrayBuffer,
    )
    return new TextDecoder().decode(plainBuffer)
  } catch (err) {
    if (err instanceof TotpDecryptError) throw err
    throw new TotpDecryptError()
  }
}
