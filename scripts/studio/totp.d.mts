export function generateBase32Secret(byteLength?: number): string
export function decodeBase32(secret: string): Buffer
export function totpCode(secret: string, timeMs?: number, period?: number, digits?: number): string
export function verifyTotp(secret: string, input: string, timeMs?: number, window?: number): boolean
export function otpauthUri(opts: { issuer?: string; email: string; secret: string }): string
export function generatePassword(length?: number): string
export function hashPassword(password: string): string
export function verifyPassword(password: string, stored: string): boolean
