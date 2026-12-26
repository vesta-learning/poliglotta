/**
 * Gestione autenticazione con PBKDF2 via WebCrypto (nativo nei Worker e in Node).
 * Nessuna dipendenza esterna da `crypto` o `bcrypt`.
 */

export function generaSalt(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

export function generaToken(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

export async function hashPassword(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const salt = new Uint8Array(saltHex.match(/.{1,2}/g)?.map(byte => Number.parseInt(byte, 16)) ?? [])
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  )
  return Array.from(new Uint8Array(derivedBits), b => b.toString(16).padStart(2, '0')).join('')
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

export async function verificaPassword(password: string, hashSalvato: string, saltHex: string): Promise<boolean> {
  const hashCalcolato = await hashPassword(password, saltHex)
  return constantTimeEqual(hashCalcolato, hashSalvato)
}
