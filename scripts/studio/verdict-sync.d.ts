export interface VerdictSnapshot {
  base_verdict_id: string
  current: unknown
}
export interface VerdictSaveResult {
  ok: boolean
  status: number
  data: Record<string, unknown>
}
export function createVerdictSync(fetcher?: (url: string, options?: RequestInit) => Promise<Response>): {
  capture(recordId: string): Promise<VerdictSnapshot>
  read(recordId: string): Promise<VerdictSnapshot>
  save(payload: { record_id: string; [key: string]: unknown }, expected?: string): Promise<VerdictSaveResult>
}
