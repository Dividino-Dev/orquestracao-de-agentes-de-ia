import { CopilotError, exchangeCopilotToken, getViewer, listModels, pollDeviceFlow } from '@/lib/copilot/github'
import { jsonNoStore, readJsonObject, toErrorResponse } from '@/lib/copilot/http'
import { isGitHubToken, type CopilotConnection } from '@/lib/copilot/protocol'

export const runtime = 'nodejs'

const DEVICE_CODE_PATTERN = /^[A-Za-z0-9]{8,128}$/

export async function POST(req: Request) {
  const body = await readJsonObject(req)
  const deviceCode = typeof body?.deviceCode === 'string' ? body.deviceCode : ''
  if (!DEVICE_CODE_PATTERN.test(deviceCode)) {
    return jsonNoStore({ status: 'error', message: 'Código de dispositivo inválido. Inicie a conexão de novo.' }, 400)
  }

  try {
    const polled = await pollDeviceFlow(deviceCode)
    if (polled.status !== 'ok') {
      return jsonNoStore({ status: polled.status })
    }
    if (!isGitHubToken(polled.token)) {
      return jsonNoStore({ status: 'error', message: 'O GitHub devolveu uma credencial inesperada. Tente conectar novamente.' })
    }

    const viewer = await getViewer(polled.token)
    const session = await exchangeCopilotToken(polled.token)
    const models = await listModels(session)

    const connection: CopilotConnection = {
      token: polled.token,
      login: viewer.login,
      name: viewer.name,
      avatarUrl: viewer.avatarUrl,
      plan: session.plan,
      apiBase: session.apiBase,
      models,
      connectedAt: Date.now(),
    }
    return jsonNoStore({ status: 'ok', connection })
  } catch (error) {
    if (error instanceof CopilotError) {
      return jsonNoStore({ status: 'error', message: error.message })
    }
    const { status, body: errorBody } = toErrorResponse(error, 'Não foi possível concluir a conexão com o Copilot.')
    return jsonNoStore({ status: 'error', message: errorBody.error }, status)
  }
}
