export const COPILOT_CLIENT_ID = 'Iv1.b507a08c87ecfe98'
export const COPILOT_SCOPES = 'read:user'
export const VERIFICATION_URI = 'https://github.com/login/device'

export const GITHUB_TOKEN_PATTERN = /^(ghu_|gho_)[A-Za-z0-9_]{10,255}$/
export const COPILOT_MODEL_PATTERN = /^[A-Za-z0-9._:/-]{1,80}$/

export type ModelInfo = {
  id: string
  name: string
  vendor: string | null
  preview: boolean
}

export type CopilotQuota = {
  percentRemaining: number
  remaining: number | null
  entitlement: number | null
  resetAt: string | null
}

export type CopilotQuotaFields = {
  copilot_plan: string | null
  quota_reset_date: string | null
  quota_snapshots: Record<string, Record<string, string | number | boolean | null>> | null
}

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export type ChatStreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'error'; message: string }
  | { type: 'done' }

export type DeviceStart = {
  deviceCode: string
  userCode: string
  verificationUri: string
  expiresIn: number
  interval: number
}

export type CopilotConnection = {
  token: string
  login: string
  name: string | null
  avatarUrl: string | null
  plan: string
  apiBase: string
  models: ModelInfo[]
  quota?: CopilotQuota | null
  connectedAt: number
}

export function isGitHubToken(value: unknown): value is string {
  return typeof value === 'string' && GITHUB_TOKEN_PATTERN.test(value)
}

export function isChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== 'object') return false
  const m = value as Record<string, unknown>
  return (
    (m.role === 'system' || m.role === 'user' || m.role === 'assistant') &&
    typeof m.content === 'string' &&
    m.content.length > 0 &&
    m.content.length <= 120_000
  )
}
