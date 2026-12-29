import 'server-only'

import * as tls from 'node:tls'

import {
  COPILOT_CLIENT_ID,
  COPILOT_SCOPES,
  VERIFICATION_URI,
  type CopilotQuota,
  type CopilotQuotaFields,
  type DeviceStart,
  type ModelInfo,
} from './protocol'

const GITHUB_API = 'https://api.github.com'
const GITHUB_WEB = 'https://github.com'

if (process.platform === 'win32' && tls.getCACertificates && tls.setDefaultCACertificates) {
  tls.setDefaultCACertificates([...tls.getCACertificates('default'), ...tls.getCACertificates('system')])
}

// Cabeçalhos do cliente oficial do Copilot no VS Code. A API do Copilot valida
// estes campos, então eles são enviados em todas as chamadas server-side.
const EDITOR_VERSION = 'vscode/1.107.0'
const EDITOR_PLUGIN_VERSION = 'copilot-chat/0.35.0'
const USER_AGENT = 'GitHubCopilotChat/0.35.0'
const API_VERSION = '2026-01-09'

export class CopilotError extends Error {
  code: string
  status: number

  constructor(code: string, status: number, message: string) {
    super(message)
    this.code = code
    this.status = status
  }
}

export type CopilotSession = {
  sessionToken: string
  apiBase: string
  expiresAt: number
  plan: string
}

function githubHeaders(githubToken: string): Record<string, string> {
  return {
    accept: 'application/json',
    authorization: `token ${githubToken}`,
    'editor-version': EDITOR_VERSION,
    'editor-plugin-version': EDITOR_PLUGIN_VERSION,
    'user-agent': USER_AGENT,
    'x-github-api-version': API_VERSION,
    'x-vscode-user-agent-library-version': 'electron-fetch',
  }
}

export function copilotHeaders(sessionToken: string): Record<string, string> {
  return {
    'content-type': 'application/json',
    authorization: `Bearer ${sessionToken}`,
    'copilot-integration-id': 'vscode-chat',
    'editor-version': EDITOR_VERSION,
    'editor-plugin-version': EDITOR_PLUGIN_VERSION,
    'user-agent': USER_AGENT,
    'openai-intent': 'conversation-panel',
    'x-github-api-version': API_VERSION,
    'x-request-id': crypto.randomUUID(),
    'x-vscode-user-agent-library-version': 'electron-fetch',
  }
}

function unreachable(): CopilotError {
  return new CopilotError('network', 502, 'Não foi possível falar com o GitHub agora. Tente de novo em instantes.')
}

export async function startDeviceFlow(): Promise<DeviceStart> {
  let res: Response
  try {
    res = await fetch(`${GITHUB_WEB}/login/device/code`, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ client_id: COPILOT_CLIENT_ID, scope: COPILOT_SCOPES }),
      cache: 'no-store',
    })
  } catch {
    throw unreachable()
  }
  if (!res.ok) {
    throw new CopilotError('device_start_failed', 502, 'O GitHub não emitiu o código de autorização.')
  }
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
  if (!data || typeof data.device_code !== 'string' || typeof data.user_code !== 'string') {
    throw new CopilotError('device_start_failed', 502, 'O GitHub devolveu uma resposta inesperada.')
  }
  return {
    deviceCode: data.device_code,
    userCode: data.user_code,
    verificationUri: typeof data.verification_uri === 'string' ? data.verification_uri : VERIFICATION_URI,
    expiresIn: Number(data.expires_in ?? 900),
    interval: Number(data.interval ?? 5),
  }
}

export type DevicePollResult =
  | { status: 'ok'; token: string }
  | { status: 'pending' }
  | { status: 'slow_down' }
  | { status: 'expired' }
  | { status: 'denied' }

export async function pollDeviceFlow(deviceCode: string): Promise<DevicePollResult> {
  let res: Response
  try {
    res = await fetch(`${GITHUB_WEB}/login/oauth/access_token`, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({
        client_id: COPILOT_CLIENT_ID,
        device_code: deviceCode,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      }),
      cache: 'no-store',
    })
  } catch {
    throw unreachable()
  }
  if (!res.ok) {
    throw new CopilotError('device_poll_failed', 502, 'O GitHub não respondeu à verificação do código.')
  }
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
  if (data && typeof data.access_token === 'string') {
    return { status: 'ok', token: data.access_token }
  }
  switch (data?.error) {
    case 'authorization_pending':
      return { status: 'pending' }
    case 'slow_down':
      return { status: 'slow_down' }
    case 'expired_token':
      return { status: 'expired' }
    case 'access_denied':
      return { status: 'denied' }
    default:
      throw new CopilotError('device_poll_failed', 502, 'O GitHub recusou a verificação do código.')
  }
}

type GithubLookup = {
  ok: boolean
  status: number
  data: Record<string, unknown> | null
}

async function githubGet(githubToken: string, path: string): Promise<GithubLookup> {
  let res: Response
  try {
    res = await fetch(`${GITHUB_API}${path}`, { headers: githubHeaders(githubToken), cache: 'no-store' })
  } catch {
    throw unreachable()
  }
  const raw = (await res.json().catch(() => null)) as unknown
  const data = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null
  return { ok: res.ok, status: res.status, data }
}

export async function getCopilotQuota(
  githubToken: string,
): Promise<{ quota: CopilotQuota | null; fields: CopilotQuotaFields }> {
  const result = await githubGet(githubToken, '/copilot_internal/user')
  if (!result.ok) {
    if (result.status === 401 || result.status === 403) {
      throw new CopilotError('quota_forbidden', result.status, 'O GitHub não permitiu consultar a cota do Copilot.')
    }
    throw new CopilotError('quota_unavailable', 502, 'Não foi possível consultar a cota do Copilot.')
  }

  const snapshots = result.data?.quota_snapshots
  const fields: CopilotQuotaFields = {
    copilot_plan: typeof result.data?.copilot_plan === 'string' ? result.data.copilot_plan : null,
    quota_reset_date: typeof result.data?.quota_reset_date === 'string' ? result.data.quota_reset_date : null,
    quota_snapshots: null,
  }
  if (snapshots && typeof snapshots === 'object' && !Array.isArray(snapshots)) {
    fields.quota_snapshots = Object.fromEntries(
      Object.entries(snapshots as Record<string, unknown>).flatMap(([name, rawSnapshot]) => {
        if (!rawSnapshot || typeof rawSnapshot !== 'object' || Array.isArray(rawSnapshot)) return []
        const safeFields = Object.fromEntries(
          Object.entries(rawSnapshot as Record<string, unknown>).filter(
            ([, value]) =>
              value === null ||
              typeof value === 'string' ||
              typeof value === 'number' ||
              typeof value === 'boolean',
          ),
        ) as Record<string, string | number | boolean | null>
        return [[name, safeFields]]
      }),
    )
  }
  if (!snapshots || typeof snapshots !== 'object' || Array.isArray(snapshots)) {
    return { quota: null, fields }
  }
  const quota = (snapshots as Record<string, unknown>).chat
  if (!quota || typeof quota !== 'object' || Array.isArray(quota)) return { quota: null, fields }

  const data = quota as Record<string, unknown>
  const percentRemaining =
    typeof data.percent_remaining === 'number' && Number.isFinite(data.percent_remaining)
      ? data.percent_remaining
      : null
  if (percentRemaining === null) return { quota: null, fields }

  const entitlement = typeof data.entitlement === 'number' && Number.isFinite(data.entitlement) ? data.entitlement : null
  const remaining =
    typeof data.remaining === 'number' && Number.isFinite(data.remaining)
      ? data.remaining
      : typeof data.quota_remaining === 'number' && Number.isFinite(data.quota_remaining)
        ? data.quota_remaining
        : null

  return {
    quota: {
      percentRemaining,
      remaining,
      entitlement,
      resetAt: fields.quota_reset_date,
    },
    fields,
  }
}

export async function getViewer(githubToken: string): Promise<{
  login: string
  name: string | null
  avatarUrl: string | null
}> {
  const profile = await githubGet(githubToken, '/user')
  if (profile.ok && typeof profile.data?.login === 'string') {
    return {
      login: profile.data.login,
      name: typeof profile.data.name === 'string' ? profile.data.name : null,
      avatarUrl: typeof profile.data.avatar_url === 'string' ? profile.data.avatar_url : null,
    }
  }

  // Tokens emitidos pelo app do Copilot podem ser aceitos pelo /user com restrição;
  // o endpoint interno do Copilot expõe a mesma identidade e serve de alternativa.
  const copilotUser = await githubGet(githubToken, '/copilot_internal/user')
  if (copilotUser.ok && typeof copilotUser.data?.login === 'string') {
    const login = copilotUser.data.login
    return {
      login,
      name: typeof copilotUser.data.name === 'string' ? copilotUser.data.name : null,
      avatarUrl: `https://github.com/${encodeURIComponent(login)}.png?size=128`,
    }
  }

  const status = profile.status >= 400 ? profile.status : copilotUser.status
  if (status === 401) {
    throw new CopilotError(
      'viewer_failed',
      401,
      'O GitHub recusou a credencial autorizada (401). Reconecte sua conta do GitHub.',
    )
  }
  if (status === 403) {
    throw new CopilotError(
      'viewer_failed',
      403,
      'O GitHub bloqueou a leitura do seu perfil (403). Reconecte sua conta; se continuar, verifique se a organização permite o acesso do GitHub Copilot.',
    )
  }
  throw new CopilotError(
    'viewer_failed',
    502,
    `Não foi possível ler o perfil do GitHub autorizado (código ${status}). Tente conectar novamente.`,
  )
}

function resolveApiBase(endpointsApi: unknown, sku: unknown): string {
  if (typeof endpointsApi === 'string' && /^https:\/\/[\w.-]+\.githubcopilot\.com\/?$/.test(endpointsApi)) {
    return endpointsApi.replace(/\/$/, '')
  }
  const s = typeof sku === 'string' ? sku.toLowerCase() : ''
  if (s.includes('enterprise')) return 'https://api.enterprise.githubcopilot.com'
  if (s.includes('business')) return 'https://api.business.githubcopilot.com'
  return 'https://api.githubcopilot.com'
}

function planLabel(sku: unknown): string {
  const s = typeof sku === 'string' ? sku.toLowerCase() : ''
  if (s.includes('enterprise')) return 'Copilot Enterprise'
  if (s.includes('business')) return 'Copilot Business'
  if (s.includes('student')) return 'Copilot Student'
  if (s.includes('individual') || s.includes('pro') || s.includes('free')) return 'Copilot Individual'
  return 'GitHub Copilot'
}

// Troca o token do usuário (ghu_/gho_) por um token de sessão curto do Copilot.
export async function exchangeCopilotToken(githubToken: string): Promise<CopilotSession> {
  let res: Response
  try {
    res = await fetch(`${GITHUB_API}/copilot_internal/v2/token`, {
      headers: githubHeaders(githubToken),
      cache: 'no-store',
    })
  } catch {
    throw unreachable()
  }
  if (res.status === 401 || res.status === 403 || res.status === 404) {
    throw new CopilotError(
      'not_entitled',
      403,
      'Esta conta do GitHub não tem o GitHub Copilot ativo. Ative a assinatura ou conecte outra conta.',
    )
  }
  if (!res.ok) {
    throw new CopilotError('token_exchange_failed', 502, 'O Copilot não emitiu uma sessão para esta conta.')
  }
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
  if (!data || typeof data.token !== 'string') {
    throw new CopilotError('token_exchange_failed', 502, 'O Copilot devolveu uma sessão inesperada.')
  }
  const endpoints = (data.endpoints ?? null) as Record<string, unknown> | null
  return {
    sessionToken: data.token,
    apiBase: resolveApiBase(endpoints?.api, data.sku),
    expiresAt: Number(data.expires_at ?? 0),
    plan: planLabel(data.sku),
  }
}

export async function listModels(session: CopilotSession): Promise<ModelInfo[]> {
  let res: Response
  try {
    res = await fetch(`${session.apiBase}/models`, {
      headers: copilotHeaders(session.sessionToken),
      cache: 'no-store',
    })
  } catch {
    throw unreachable()
  }
  if (res.status === 401 || res.status === 403) {
    throw new CopilotError('session_rejected', 401, 'A sessão do Copilot foi recusada. Reconecte sua conta do GitHub.')
  }
  if (!res.ok) {
    throw new CopilotError('models_failed', 502, 'Não foi possível listar os modelos do Copilot.')
  }
  const data = (await res.json().catch(() => null)) as { data?: unknown } | null
  const rows = Array.isArray(data?.data) ? (data.data as Record<string, unknown>[]) : []
  const seen = new Set<string>()
  const models: ModelInfo[] = []
  for (const row of rows) {
    if (!row || typeof row.id !== 'string' || seen.has(row.id)) continue
    if (row.model_picker_enabled !== true) continue
    const caps = (row.capabilities ?? null) as Record<string, unknown> | null
    const type = typeof caps?.type === 'string' ? caps.type : 'chat'
    if (type !== 'chat') continue
    const policy = (row.policy ?? null) as Record<string, unknown> | null
    if (policy?.state === 'disabled') continue
    seen.add(row.id)
    models.push({
      id: row.id,
      name: typeof row.name === 'string' && row.name.trim() ? row.name : row.id,
      vendor: typeof row.vendor === 'string' ? row.vendor : null,
      preview: row.preview === true,
    })
  }

  models.sort((a, b) => Number(a.preview) - Number(b.preview) || a.name.localeCompare(b.name))

  console.log(
    '[v0] models tally',
    JSON.stringify({
      rows: rows.length,
      selectableChat: models.length,
      first: models.slice(0, 8).map((model) => model.id),
    }),
  )

  return models
}
