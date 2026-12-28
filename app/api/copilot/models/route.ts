import { exchangeCopilotToken, listModels } from '@/lib/copilot/github'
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
    const session = await exchangeCopilotToken(token)
    const models = await listModels(session)
    return jsonNoStore({ models })
  } catch (error) {
    const { status, body: errorBody } = toErrorResponse(error, 'Não foi possível atualizar a lista de modelos.')
    return jsonNoStore(errorBody, status)
  }
}
