/**
 * Superficie pubblica di @poliglotta/core.
 *
 * Tutto quello che sta qui è TypeScript puro: nessun accesso al DOM, nessuna
 * API di Node né di Cloudflare. Gira identico nel sito, nel pannello admin e
 * nel validatore, ed è il motivo per cui il formato del save code esiste in
 * una sola implementazione invece che in tre.
 */

/** Versione del formato dati serializzato (save code e pack). */
export const VERSION = 1

export * from './types.ts'
export * from './bytes.ts'
export * from './rng.ts'
export * from './ids.ts'
export * from './savecode.ts'
export * from './progress-bitmap.ts'
export * from './progress-catalog-v1.ts'
export * from './pack.ts'
export * from './grade.ts'
export * from './mastery.ts'
export * from './compose.ts'
export * from './placement.ts'
export * from './reputation.ts'
export * from './cc-verify.ts'
