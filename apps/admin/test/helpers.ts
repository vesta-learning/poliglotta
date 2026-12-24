import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import worker from '../src/index.ts'

export function createTestDb(options: { doubleApplySchema?: boolean } = {}) {
  const sql = new DatabaseSync(':memory:')
  const schema = readFileSync('apps/admin/schema.sql', 'utf8')
  sql.exec(schema)
  if (options.doubleApplySchema !== false) {
    // Confirm idempotency of tables & indexes
    sql.exec(schema)
  }

  const DB = {
    prepare(query: string) {
      const stmt = sql.prepare(query)
      let args: (number | string | null)[] = []
      return {
        bind(...values: (number | string | null)[]) {
          args = values
          return this
        },
        async first() {
          return stmt.get(...args) ?? null
        },
        async all() {
          return { results: stmt.all(...args) }
        },
        run() {
          return { meta: stmt.run(...args) }
        },
      }
    },
    async batch(statements: { run(): unknown }[]) {
      sql.exec('BEGIN')
      try {
        const results = statements.map((s) => s.run())
        sql.exec('COMMIT')
        return results
      } catch (error) {
        sql.exec('ROLLBACK')
        throw error
      }
    },
  } as unknown as D1Database

  return { sql, DB }
}

export interface CallOptions {
  token?: string
  method?: string
  headers?: Record<string, string>
  body?: unknown
  rateLimitMax?: string
  storage?: unknown
}

export function createWorkerCaller(DB: D1Database) {
  return (path: string, opts: CallOptions = {}) =>
    worker.fetch(
      new Request('https://staff.poliglotta.org' + path, {
        method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
        headers: {
          ...(opts.token ? { Authorization: 'Bearer ' + opts.token } : {}),
          ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(opts.headers ?? {}),
        },
        ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
      }),
      {
        DB,
        ...(opts.rateLimitMax ? { RATE_LIMIT_MAX: opts.rateLimitMax } : {}),
        ...(opts.storage ? { STORAGE: opts.storage } : {}),
      } as Parameters<typeof worker.fetch>[1],
    )
}
