interface D1PreparedStatement {
  bind(...values: any[]): D1PreparedStatement
  first<T = unknown>(colName?: string): Promise<T | null>
  all<T = unknown>(): Promise<{ results?: T[] }>
  run(): Promise<any>
}

interface D1Database {
  batch(statements: D1PreparedStatement[]): Promise<{ meta: { changes: number } }[]>
  prepare(query: string): D1PreparedStatement
}
