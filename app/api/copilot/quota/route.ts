import { getCopilotQuota } from '@/lib/copilot/github'
import { jsonNoStore, readJsonObject, toErrorResponse } from '@/lib/copilot/http'
import { isGitHubToken } from '@/lib/copilot/protocol'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  const body = await readJsonObject(req)
  const token = body?.token
  if (!isGitHubToken(token)) {
    return jsonNoStore({ error: 'Conexão inválida. Reconecte sua conta do GitHub.' }, 400)
  }

  try {
    const result = await getCopilotQuota(token)
    return jsonNoStore(result)
  } catch (error) {
    const { status, body: errorBody } = toErrorResponse(error, 'Não foi possível consultar a cota do Copilot.')
    return jsonNoStore(errorBody, status)
  }
}
