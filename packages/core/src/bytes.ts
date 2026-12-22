/** Scrittore di byte con varint LEB128 senza segno. */
export class ByteWriter {
  #out: number[] = []

  u8(n: number): void {
    this.#out.push(n & 0xff)
  }

  varint(n: number): void {
    if (!Number.isInteger(n) || n < 0) {
      throw new RangeError(`varint richiede un intero non negativo, ricevuto ${n}`)
    }
    let v = n
    while (v >= 0x80) {
      this.#out.push((v % 128) | 0x80)
      v = Math.floor(v / 128)
    }
    this.#out.push(v)
  }

  bytes(b: Uint8Array): void {
    for (const x of b) this.#out.push(x)
  }

  finish(): Uint8Array {
    return Uint8Array.from(this.#out)
  }
}

export class ByteReader {
  #buf: Uint8Array
  #pos = 0

  constructor(buf: Uint8Array) {
    this.#buf = buf
  }

  get done(): boolean {
    return this.#pos >= this.#buf.length
  }

  u8(): number {
    if (this.done) throw new RangeError('lettura oltre la fine del buffer')
    return this.#buf[this.#pos++]!
  }

  varint(): number {
    let risultato = 0
    let scala = 1
    for (;;) {
      const b = this.u8()
      risultato += (b & 0x7f) * scala
      if ((b & 0x80) === 0) return risultato
      scala *= 128
    }
  }

  bytes(n: number): Uint8Array {
    if (this.#pos + n > this.#buf.length) throw new RangeError('lettura oltre la fine del buffer')
    const slice = this.#buf.subarray(this.#pos, this.#pos + n)
    this.#pos += n
    return slice
  }
}

const TABELLA_CRC = (() => {
  const t = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[i] = c >>> 0
  }
  return t
})()

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff
  for (const b of data) c = TABELLA_CRC[(c ^ b) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

export function toBase64Url(data: Uint8Array): string {
  let s = ''
  for (let i = 0; i < data.length; i += 3) {
    const a = data[i]!
    const b = data[i + 1]
    const c = data[i + 2]
    s += ALFABETO[a >> 2]! + ALFABETO[((a & 3) << 4) | ((b ?? 0) >> 4)]!
    if (b === undefined) break
    s += ALFABETO[((b & 15) << 2) | ((c ?? 0) >> 6)]!
    if (c === undefined) break
    s += ALFABETO[c & 63]!
  }
  return s
}

export function fromBase64Url(s: string): Uint8Array {
  const out: number[] = []
  let acc = 0
  let bit = 0
  for (const ch of s) {
    const v = ALFABETO.indexOf(ch)
    if (v < 0) throw new SyntaxError(`carattere non valido in base64url: ${ch}`)
    acc = ((acc << 6) | v) & 0xfffff
    bit += 6
    if (bit >= 8) {
      bit -= 8
      out.push((acc >> bit) & 0xff)
    }
  }
  return Uint8Array.from(out)
}

type Trasformatore = { readable: ReadableStream; writable: WritableStream }

async function attraversa(data: Uint8Array, t: Trasformatore): Promise<Uint8Array> {
  const sorgente = new Blob([data as unknown as BlobPart]).stream()
  const risultato = sorgente.pipeThrough(t as ReadableWritablePair<Uint8Array, Uint8Array>)
  return new Uint8Array(await new Response(risultato as BodyInit).arrayBuffer())
}

export const deflate = (data: Uint8Array): Promise<Uint8Array> =>
  attraversa(data, new CompressionStream('deflate-raw'))

export const inflate = (data: Uint8Array): Promise<Uint8Array> =>
  attraversa(data, new DecompressionStream('deflate-raw'))
