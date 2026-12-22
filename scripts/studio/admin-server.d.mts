import type { Server } from 'node:http'
import type { DatabaseSync } from 'node:sqlite'
export interface AdminAccountCredentials {
  email: string
  password: string
  totpSecret: string
  uri: string
}
export interface AgentTokenResult {
  id: string
  label: string
  token: string
  expiresAt: string
}
export function createAgentToken(db: DatabaseSync, label?: string, daysValid?: number): AgentTokenResult
export function revokeAgentToken(db: DatabaseSync, id: string): boolean
export function studioServer(
  dir?: string,
  dbFile?: string,
  options?: { adminEmail?: string; resetAdmin?: boolean; localAutoLogin?: boolean },
): { server: Server; code: string; createdAccount: AdminAccountCredentials | null; db: DatabaseSync }
