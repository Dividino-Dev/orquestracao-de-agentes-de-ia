import { startDeviceFlow } from '@/lib/copilot/github'
import { jsonNoStore, toErrorResponse } from '@/lib/copilot/http'

export const runtime = 'nodejs'

export async function POST() {
  try {
    return jsonNoStore(await startDeviceFlow())
  } catch (error) {
    const { status, body } = toErrorResponse(error, 'Não foi possível iniciar a conexão com o GitHub.')
    return jsonNoStore(body, status)
  }
}
