import { ByteReader, ByteWriter, crc32, deflate, fromBase64Url, inflate, toBase64Url } from './bytes.ts'

/** Lossless compressed JSON envelope used by cloud user_progress storage. */
export const PROGRESS_ENVELOPE_PREFIX = 'PGZ1.'

/** Versioned append-only bitmap + sparse binary progress codec. */
export const PROGRESS_BITMAP_PREFIX = 'PGB1.'

/** Cloud progress envelope where each `polyglotta.studio.*` snapshot is encoded as `PGB1.`. */
export const PROGRESS_CLOUD_PREFIX = 'PGB2.'

const BITMAP_FORMAT_VERSION = 1
const DEFAULT_EPOCH_DAYS = 20_454 // 2026-01-01T00:00:00Z
const ANCHOR_RE = /^b-(\d{1,4})$/

/**
 * Append-only catalog mapping stable string IDs to compact integer slot indices.
 * Rules:
 * - Never shift or reuse an existing slot index.
 * - Always append new IDs at the end.
 * - Retired IDs stay in place as `null` tombstones until an explicit vN -> vN+1 migration.
 */
export interface ProgressCatalogManifest {
  version: number
  epochDays: number
  lessons: ReadonlyArray<string | null>
  questions: ReadonlyArray<string | null>
  vocab: ReadonlyArray<string | null>
  chapters: ReadonlyArray<string | null>
}

export type VocabEntry =
  | boolean
  | string
  | number
  | { known: boolean; dueAt: number; intervalDays: number }

export interface StudioProgressSnapshot {
  scores?: Record<string, string>
  tests?: Record<string, string>
  attempts?: Record<string, number>
  pending?: string[]
  first?: Record<string, { at: number; ok: boolean }>
  applications?: Record<string, { revision: string; ok: boolean }>
  schedule?: Record<string, { step: number; at: number }>
  vocab?: Record<string, VocabEntry>
  bookmarks?: Record<string, string>
  testHistory?: Record<string, Array<{ score: string; ok: number; total: number; at: number }>>
  [extra: string]: unknown
}

export interface DecodedBitmapProgress {
  formatVersion: number
  manifestVersion: number
  snapshot: StudioProgressSnapshot
}

const enc = new TextEncoder()
const dec = new TextDecoder()

function appendCrc(corpo: Uint8Array): Uint8Array {
  const out = new Uint8Array(corpo.length + 4)
  out.set(corpo)
  new DataView(out.buffer).setUint32(corpo.length, crc32(corpo), true)
  return out
}

function stripAndVerifyCrc(dati: Uint8Array): Uint8Array {
  if (dati.length < 5) throw new SyntaxError('payload compresso troppo corto')
  const corpo = dati.subarray(0, dati.length - 4)
  const expected = new DataView(dati.buffer, dati.byteOffset, dati.byteLength).getUint32(corpo.length, true)
  if (crc32(corpo) !== expected) throw new SyntaxError('controllo CRC32 non valido')
  return corpo
}

/**
 * Compresses any JSON-serializable value with deflate-raw + CRC32 (`PGZ1.`).
 * Returns whichever representation is strictly smaller: plain JSON or `PGZ1.<base64url>`.
 */
export async function packProgressEnvelope(value: unknown): Promise<string> {
  const json = JSON.stringify(value)
  const raw = enc.encode(json)
  // Very small payloads never shrink after base64url + prefix + CRC32 overhead.
  if (raw.byteLength < 64) return json
  const packed = PROGRESS_ENVELOPE_PREFIX + toBase64Url(await deflate(appendCrc(raw)))
  return packed.length < json.length ? packed : json
}

/**
 * Transparently reads either a `PGZ1.` compressed envelope or legacy plain JSON.
 */
export async function unpackProgressEnvelope(stored: string): Promise<unknown> {
  if (stored.startsWith(PROGRESS_ENVELOPE_PREFIX)) {
    const raw = stripAndVerifyCrc(await inflate(fromBase64Url(stored.slice(PROGRESS_ENVELOPE_PREFIX.length))))
    return JSON.parse(dec.decode(raw))
  }
  return JSON.parse(stored)
}

function buildIndex(list: ReadonlyArray<string | null>): Map<string, number> {
  const map = new Map<string, number>()
  for (let i = 0; i < list.length; i++) {
    const id = list[i]
    if (id !== null && id !== undefined) map.set(id, i)
  }
  return map
}

function writeBitmap(w: ByteWriter, setSlots: number[]): void {
  if (setSlots.length === 0) {
    w.varint(0)
    return
  }
  const maxSlot = Math.max(...setSlots)
  const byteLen = Math.floor(maxSlot / 8) + 1
  const buf = new Uint8Array(byteLen)
  for (const s of setSlots) {
    buf[s >> 3]! |= 1 << (s & 7)
  }
  w.varint(byteLen)
  w.bytes(buf)
}

function readBitmap(r: ByteReader): number[] {
  const byteLen = r.varint()
  const buf = r.bytes(byteLen)
  const slots: number[] = []
  for (let i = 0; i < buf.length; i++) {
    let b = buf[i]!
    if (b === 0) continue
    for (let bit = 0; bit < 8; bit++) {
      if ((b & (1 << bit)) !== 0) slots.push(i * 8 + bit)
    }
  }
  return slots
}

function writeSignedDelta(w: ByteWriter, delta: number): void {
  // ZigZag-like encoding safe across all 52-bit JS integer deltas
  if (delta >= 0) w.varint(delta * 2)
  else w.varint((-delta) * 2 - 1)
}

function readSignedDelta(r: ByteReader): number {
  const z = r.varint()
  return z % 2 === 0 ? z / 2 : -((z + 1) / 2)
}

function parseScore(value: unknown): [number, number] | null {
  if (typeof value !== 'string') return null
  const m = /^(0|[1-9][0-9]*) \/ (0|[1-9][0-9]*)$/.exec(value)
  if (!m) return null
  const ok = Number(m[1])
  const total = Number(m[2])
  if (!Number.isSafeInteger(ok) || !Number.isSafeInteger(total) || total <= 0 || ok > total) return null
  return [ok, total]
}

/**
 * Append new IDs to an existing manifest without ever shifting or reusing previous slots.
 * Retired IDs (if omitted from `additions`) remain untouched at their original positions.
 */
export function appendCatalogSlots(
  manifest: ProgressCatalogManifest,
  additions: Partial<Record<'lessons' | 'questions' | 'vocab' | 'chapters', ReadonlyArray<string>>>,
): ProgressCatalogManifest {
  const extend = (base: ReadonlyArray<string | null>, next?: ReadonlyArray<string>): Array<string | null> => {
    const out = base.slice()
    if (!next || next.length === 0) return out
    const seen = new Set(out.filter((x): x is string => x !== null))
    for (const id of next) {
      if (!seen.has(id)) {
        out.push(id)
        seen.add(id)
      }
    }
    return out
  }
  return {
    version: manifest.version,
    epochDays: manifest.epochDays ?? DEFAULT_EPOCH_DAYS,
    lessons: extend(manifest.lessons, additions.lessons),
    questions: extend(manifest.questions, additions.questions),
    vocab: extend(manifest.vocab, additions.vocab),
    chapters: extend(manifest.chapters, additions.chapters),
  }
}

/**
 * Encodes a Studio progress snapshot into `PGB1.<base64url>`.
 * Known fields mapped in `manifest` are stored as 1-bit bitmaps + delta-encoded varints.
 * Any unknown keys, new IDs not yet in the manifest, or rich extras fall through losslessly
 * into a compact JSON tail so zero learner data is ever lost.
 */
export async function encodeProgressBitmap(
  snapshot: StudioProgressSnapshot,
  manifest: ProgressCatalogManifest,
): Promise<string> {
  const lessonIdx = buildIndex(manifest.lessons)
  const questionIdx = buildIndex(manifest.questions)
  const vocabIdx = buildIndex(manifest.vocab)
  const chapterIdx = buildIndex(manifest.chapters)
  const epochMs = (manifest.epochDays ?? DEFAULT_EPOCH_DAYS) * 86_400_000

  const extra: Record<string, unknown> = {}
  const w = new ByteWriter()
  w.u8(BITMAP_FORMAT_VERSION)
  w.varint(manifest.version)
  w.varint(manifest.epochDays ?? DEFAULT_EPOCH_DAYS)

  // 1. pending lessons -> 1-bit bitmap
  const pendingSlots: number[] = []
  const pendingExtra: string[] = []
  if (Array.isArray(snapshot.pending)) {
    for (const slug of snapshot.pending) {
      const slot = lessonIdx.get(slug)
      if (slot !== undefined) pendingSlots.push(slot)
      else pendingExtra.push(slug)
    }
  }
  writeBitmap(w, pendingSlots)
  if (pendingExtra.length) extra.pending = pendingExtra

  // 2. lesson scores -> sparse (deltaSlot, ok, total)
  const scores: Array<[number, number, number]> = []
  const scoresExtra: Record<string, string> = {}
  if (snapshot.scores && typeof snapshot.scores === 'object') {
    for (const [slug, val] of Object.entries(snapshot.scores)) {
      const slot = lessonIdx.get(slug)
      const parsed = parseScore(val)
      if (slot !== undefined && parsed) scores.push([slot, parsed[0], parsed[1]])
      else scoresExtra[slug] = val
    }
  }
  scores.sort((a, b) => a[0] - b[0])
  w.varint(scores.length)
  let prev = 0
  for (const [slot, ok, total] of scores) {
    w.varint(slot - prev)
    prev = slot
    w.varint(ok)
    w.varint(total)
  }
  if (Object.keys(scoresExtra).length) extra.scores = scoresExtra

  // 3. chapter/final tests -> sparse (deltaSlot, ok, total)
  const tests: Array<[number, number, number]> = []
  const testsExtra: Record<string, string> = {}
  if (snapshot.tests && typeof snapshot.tests === 'object') {
    for (const [scope, val] of Object.entries(snapshot.tests)) {
      const slot = scope === 'final' ? 0 : chapterIdx.get(scope) !== undefined ? chapterIdx.get(scope)! + 1 : undefined
      const parsed = parseScore(val)
      if (slot !== undefined && parsed) tests.push([slot, parsed[0], parsed[1]])
      else testsExtra[scope] = val
    }
  }
  tests.sort((a, b) => a[0] - b[0])
  w.varint(tests.length)
  prev = 0
  for (const [slot, ok, total] of tests) {
    w.varint(slot - prev)
    prev = slot
    w.varint(ok)
    w.varint(total)
  }
  if (Object.keys(testsExtra).length) extra.tests = testsExtra

  // 4. question attempts -> sparse (deltaSlot, count)
  const attempts: Array<[number, number]> = []
  const attemptsExtra: Record<string, number> = {}
  if (snapshot.attempts && typeof snapshot.attempts === 'object') {
    for (const [qid, count] of Object.entries(snapshot.attempts)) {
      const slot = questionIdx.get(qid)
      if (slot !== undefined && Number.isSafeInteger(count) && count >= 0) attempts.push([slot, count])
      else attemptsExtra[qid] = count
    }
  }
  attempts.sort((a, b) => a[0] - b[0])
  w.varint(attempts.length)
  prev = 0
  for (const [slot, count] of attempts) {
    w.varint(slot - prev)
    prev = slot
    w.varint(count)
  }
  if (Object.keys(attemptsExtra).length) extra.attempts = attemptsExtra

  // 5. first encounter -> presence bitmap + packed ok bitmap + delta timestamps (lossless ms)
  const firstEntries: Array<[number, number, boolean]> = []
  const firstExtra: Record<string, { at: number; ok: boolean }> = {}
  if (snapshot.first && typeof snapshot.first === 'object') {
    for (const [qid, entry] of Object.entries(snapshot.first)) {
      const slot = questionIdx.get(qid)
      if (slot !== undefined && entry && Number.isSafeInteger(entry.at) && typeof entry.ok === 'boolean') {
        firstEntries.push([slot, entry.at, entry.ok])
      } else {
        firstExtra[qid] = entry
      }
    }
  }
  firstEntries.sort((a, b) => a[0] - b[0])
  writeBitmap(w, firstEntries.map((e) => e[0]))
  const okBits: number[] = []
  for (let i = 0; i < firstEntries.length; i++) if (firstEntries[i]![2]) okBits.push(i)
  writeBitmap(w, okBits)
  let prevAt = epochMs
  for (const [, at] of firstEntries) {
    writeSignedDelta(w, at - prevAt)
    prevAt = at
  }
  if (Object.keys(firstExtra).length) extra.first = firstExtra

  // 6. SRS schedule -> sparse (deltaSlot, step, atDelta)
  const schedEntries: Array<[number, number, number]> = []
  const schedExtra: Record<string, { step: number; at: number }> = {}
  if (snapshot.schedule && typeof snapshot.schedule === 'object') {
    for (const [slug, entry] of Object.entries(snapshot.schedule)) {
      const slot = lessonIdx.get(slug)
      if (
        slot !== undefined &&
        entry &&
        Number.isSafeInteger(entry.step) &&
        entry.step >= 0 &&
        Number.isSafeInteger(entry.at)
      ) {
        schedEntries.push([slot, entry.step, entry.at])
      } else {
        schedExtra[slug] = entry
      }
    }
  }
  schedEntries.sort((a, b) => a[0] - b[0])
  w.varint(schedEntries.length)
  prev = 0
  prevAt = epochMs
  for (const [slot, step, at] of schedEntries) {
    w.varint(slot - prev)
    prev = slot
    w.varint(step)
    writeSignedDelta(w, at - prevAt)
    prevAt = at
  }
  if (Object.keys(schedExtra).length) extra.schedule = schedExtra

  // 7. vocab -> sparse (deltaSlot, flags[0=false,1=true,2=obj(known=false),3=obj(known=true)], optional dueAt+intervalDays)
  const vocabEntries: Array<[number, number, number, number]> = []
  const vocabExtra: Record<string, VocabEntry> = {}
  if (snapshot.vocab && typeof snapshot.vocab === 'object') {
    for (const [wid, val] of Object.entries(snapshot.vocab)) {
      const slot = vocabIdx.get(wid)
      if (slot !== undefined && typeof val === 'boolean') {
        vocabEntries.push([slot, val ? 1 : 0, 0, 0])
      } else if (
        slot !== undefined &&
        val &&
        typeof val === 'object' &&
        typeof val.known === 'boolean' &&
        Number.isSafeInteger(val.dueAt) &&
        Number.isSafeInteger(val.intervalDays) &&
        val.intervalDays >= 0
      ) {
        vocabEntries.push([slot, val.known ? 3 : 2, val.dueAt, val.intervalDays])
      } else {
        vocabExtra[wid] = val
      }
    }
  }
  vocabEntries.sort((a, b) => a[0] - b[0])
  w.varint(vocabEntries.length)
  prev = 0
  prevAt = epochMs
  for (const [slot, flag, dueAt, intervalDays] of vocabEntries) {
    w.varint(slot - prev)
    prev = slot
    w.u8(flag)
    if (flag >= 2) {
      writeSignedDelta(w, dueAt - prevAt)
      prevAt = dueAt
      w.varint(intervalDays)
    }
  }
  if (Object.keys(vocabExtra).length) extra.vocab = vocabExtra

  // 8. bookmarks -> sparse (deltaSlot, anchorNumber)
  const bookmarkEntries: Array<[number, number]> = []
  const bookmarkExtra: Record<string, string> = {}
  if (snapshot.bookmarks && typeof snapshot.bookmarks === 'object') {
    for (const [slug, anchor] of Object.entries(snapshot.bookmarks)) {
      const slot = lessonIdx.get(slug)
      const m = typeof anchor === 'string' ? ANCHOR_RE.exec(anchor) : null
      if (slot !== undefined && m) bookmarkEntries.push([slot, Number(m[1])])
      else bookmarkExtra[slug] = anchor
    }
  }
  bookmarkEntries.sort((a, b) => a[0] - b[0])
  w.varint(bookmarkEntries.length)
  prev = 0
  for (const [slot, anchorNum] of bookmarkEntries) {
    w.varint(slot - prev)
    prev = slot
    w.varint(anchorNum)
  }
  if (Object.keys(bookmarkExtra).length) extra.bookmarks = bookmarkExtra

  // 9. Preserve all other top-level keys (e.g. testHistory, applications, preferences) losslessly
  const handled = new Set(['pending', 'scores', 'tests', 'attempts', 'first', 'schedule', 'vocab', 'bookmarks'])
  for (const [k, v] of Object.entries(snapshot)) {
    if (!handled.has(k) && v !== undefined) extra[k] = v
  }
  const hasExtra = Object.keys(extra).length > 0
  if (hasExtra) {
    const tail = enc.encode(JSON.stringify(extra))
    w.varint(tail.byteLength)
    w.bytes(tail)
  } else {
    w.varint(0)
  }

  return PROGRESS_BITMAP_PREFIX + toBase64Url(await deflate(appendCrc(w.finish())))
}

/**
 * Decodes a `PGB1.` payload using the matching catalog manifest version from `manifests`.
 * Supports multiple historical manifest versions side-by-side for safe lazy v1 -> v2 migration.
 */
export async function decodeProgressBitmap(
  code: string,
  manifests: ReadonlyMap<number, ProgressCatalogManifest> | ReadonlyArray<ProgressCatalogManifest>,
): Promise<DecodedBitmapProgress> {
  if (!code.startsWith(PROGRESS_BITMAP_PREFIX)) {
    throw new SyntaxError('formato bitmap non riconosciuto: manca il prefisso PGB1.')
  }
  const byVersion = Array.isArray(manifests)
    ? new Map(manifests.map((m) => [m.version, m]))
    : (manifests as ReadonlyMap<number, ProgressCatalogManifest>)

  const corpo = stripAndVerifyCrc(await inflate(fromBase64Url(code.slice(PROGRESS_BITMAP_PREFIX.length))))
  const r = new ByteReader(corpo)
  const formatVersion = r.u8()
  if (formatVersion !== BITMAP_FORMAT_VERSION) {
    throw new SyntaxError(`versione formato bitmap non supportata: ${formatVersion}`)
  }
  const manifestVersion = r.varint()
  const manifest = byVersion.get(manifestVersion)
  if (!manifest) {
    throw new SyntaxError(`manifest catalogo mancante per versione ${manifestVersion}`)
  }
  const epochMs = r.varint() * 86_400_000
  const snapshot: StudioProgressSnapshot = {}

  // 1. pending
  const pendingSlots = readBitmap(r)
  if (pendingSlots.length) {
    const pending: string[] = []
    for (const s of pendingSlots) {
      const id = manifest.lessons[s]
      if (id) pending.push(id)
    }
    if (pending.length) snapshot.pending = pending
  }

  // 2. scores
  const scoreCount = r.varint()
  let prev = 0
  if (scoreCount > 0) {
    const scores: Record<string, string> = {}
    for (let i = 0; i < scoreCount; i++) {
      prev += r.varint()
      const ok = r.varint()
      const total = r.varint()
      const id = manifest.lessons[prev]
      if (id) scores[id] = `${ok} / ${total}`
    }
    if (Object.keys(scores).length) snapshot.scores = scores
  }

  // 3. tests
  const testCount = r.varint()
  prev = 0
  if (testCount > 0) {
    const tests: Record<string, string> = {}
    for (let i = 0; i < testCount; i++) {
      prev += r.varint()
      const ok = r.varint()
      const total = r.varint()
      const scope = prev === 0 ? 'final' : manifest.chapters[prev - 1]
      if (scope) tests[scope] = `${ok} / ${total}`
    }
    if (Object.keys(tests).length) snapshot.tests = tests
  }

  // 4. attempts
  const attemptCount = r.varint()
  prev = 0
  if (attemptCount > 0) {
    const attempts: Record<string, number> = {}
    for (let i = 0; i < attemptCount; i++) {
      prev += r.varint()
      const count = r.varint()
      const id = manifest.questions[prev]
      if (id) attempts[id] = count
    }
    if (Object.keys(attempts).length) snapshot.attempts = attempts
  }

  // 5. first encounter
  const firstSlots = readBitmap(r)
  const okSet = new Set(readBitmap(r))
  let prevAt = epochMs
  if (firstSlots.length > 0) {
    const first: Record<string, { at: number; ok: boolean }> = {}
    for (let i = 0; i < firstSlots.length; i++) {
      prevAt += readSignedDelta(r)
      const id = manifest.questions[firstSlots[i]!]
      if (id) first[id] = { at: prevAt, ok: okSet.has(i) }
    }
    if (Object.keys(first).length) snapshot.first = first
  }

  // 6. schedule
  const schedCount = r.varint()
  prev = 0
  prevAt = epochMs
  if (schedCount > 0) {
    const schedule: Record<string, { step: number; at: number }> = {}
    for (let i = 0; i < schedCount; i++) {
      prev += r.varint()
      const step = r.varint()
      prevAt += readSignedDelta(r)
      const id = manifest.lessons[prev]
      if (id) schedule[id] = { step, at: prevAt }
    }
    if (Object.keys(schedule).length) snapshot.schedule = schedule
  }

  // 7. vocab
  const vocabCount = r.varint()
  prev = 0
  prevAt = epochMs
  if (vocabCount > 0) {
    const vocab: Record<string, VocabEntry> = {}
    for (let i = 0; i < vocabCount; i++) {
      prev += r.varint()
      const flag = r.u8()
      const id = manifest.vocab[prev]
      if (flag >= 2) {
        prevAt += readSignedDelta(r)
        const intervalDays = r.varint()
        if (id) vocab[id] = { known: flag === 3, dueAt: prevAt, intervalDays }
      } else if (id) {
        vocab[id] = flag === 1
      }
    }
    if (Object.keys(vocab).length) snapshot.vocab = vocab
  }

  // 8. bookmarks
  const bmCount = r.varint()
  prev = 0
  if (bmCount > 0) {
    const bookmarks: Record<string, string> = {}
    for (let i = 0; i < bmCount; i++) {
      prev += r.varint()
      const anchorNum = r.varint()
      const id = manifest.lessons[prev]
      if (id) bookmarks[id] = `b-${anchorNum}`
    }
    if (Object.keys(bookmarks).length) snapshot.bookmarks = bookmarks
  }

  // 9. Merge lossless tail JSON back into the reconstructed snapshot
  const tailLen = r.varint()
  if (tailLen > 0) {
    const extra = JSON.parse(dec.decode(r.bytes(tailLen))) as Record<string, unknown>
    for (const [k, v] of Object.entries(extra)) {
      if (k === 'pending' && Array.isArray(v)) {
        snapshot.pending = [...(snapshot.pending ?? []), ...(v as string[])]
      } else if (
        (k === 'scores' || k === 'tests' || k === 'attempts' || k === 'first' || k === 'schedule' || k === 'vocab' || k === 'bookmarks') &&
        v && typeof v === 'object' && !Array.isArray(v)
      ) {
        const target = snapshot as Record<string, unknown>
        target[k] = { ...((target[k] as Record<string, unknown>) ?? {}), ...(v as Record<string, unknown>) }
      } else {
        snapshot[k] = v
      }
    }
  }

  return { formatVersion, manifestVersion, snapshot }
}

/**
 * Re-encodes a bitmap snapshot from an older catalog version (`vN`) into a newer one (`vM`).
 * Stable IDs preserve progress even when slots are reorganized or tombstones are compacted.
 */
export async function migrateProgressBitmap(
  code: string,
  manifests: ReadonlyMap<number, ProgressCatalogManifest> | ReadonlyArray<ProgressCatalogManifest>,
  targetManifest: ProgressCatalogManifest,
): Promise<string> {
  const decoded = await decodeProgressBitmap(code, manifests)
  return encodeProgressBitmap(decoded.snapshot, targetManifest)
}

function isPlainRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v)
}

/**
 * Picks the strictly smallest lossless cloud representation for `user_progress.payload`:
 * - plain JSON (for tiny payloads)
 * - `PGZ1.` (deflate-raw + CRC32 JSON)
 * - `PGB2.` (each `polyglotta.studio.*` snapshot encoded via `PGB1.` bitmap + outer `deflate-raw` + CRC32)
 */
export async function packCloudProgress(
  value: unknown,
  manifest: ProgressCatalogManifest,
): Promise<string> {
  const jsonCandidate = await packProgressEnvelope(value)
  if (!isPlainRecord(value)) return jsonCandidate

  const progressMap = isPlainRecord(value.progress) ? value.progress : null
  const target = progressMap ?? value
  const keys = Object.keys(target)
  const studioKeys = keys.filter((k) => /^polyglotta\.studio\./.test(k) && isPlainRecord(target[k]))
  if (studioKeys.length === 0) return jsonCandidate

  const encodedEntries: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(target)) {
    if (studioKeys.includes(k)) {
      encodedEntries[k] = await encodeProgressBitmap(v as StudioProgressSnapshot, manifest)
    } else {
      encodedEntries[k] = v
    }
  }
  const wrapped = progressMap
    ? { ...value, progress: encodedEntries }
    : encodedEntries
  const raw = enc.encode(JSON.stringify(wrapped))
  const pgb2 = PROGRESS_CLOUD_PREFIX + toBase64Url(await deflate(appendCrc(raw)))
  return pgb2.length < jsonCandidate.length ? pgb2 : jsonCandidate
}

/**
 * Transparently decodes `PGB2.`, `PGB1.`, `PGZ1.`, or legacy plain JSON rows.
 */
export async function unpackCloudProgress(
  stored: string,
  manifests: ReadonlyMap<number, ProgressCatalogManifest> | ReadonlyArray<ProgressCatalogManifest>,
): Promise<unknown> {
  if (stored.startsWith(PROGRESS_CLOUD_PREFIX)) {
    const raw = stripAndVerifyCrc(await inflate(fromBase64Url(stored.slice(PROGRESS_CLOUD_PREFIX.length))))
    const parsed = JSON.parse(dec.decode(raw)) as unknown
    if (!isPlainRecord(parsed)) return parsed
    const hasInner = isPlainRecord(parsed.progress)
    const target = hasInner ? (parsed.progress as Record<string, unknown>) : parsed
    const restored: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(target)) {
      if (typeof v === 'string' && v.startsWith(PROGRESS_BITMAP_PREFIX)) {
        restored[k] = (await decodeProgressBitmap(v, manifests)).snapshot
      } else {
        restored[k] = v
      }
    }
    return hasInner ? { ...parsed, progress: restored } : restored
  }
  if (stored.startsWith(PROGRESS_BITMAP_PREFIX)) {
    return (await decodeProgressBitmap(stored, manifests)).snapshot
  }
  return unpackProgressEnvelope(stored)
}
