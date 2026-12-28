import { copilotHeaders, exchangeCopilotToken } from '@/lib/copilot/github'
import { jsonNoStore, readJsonObject, toErrorResponse } from '@/lib/copilot/http'
import {
  COPILOT_MODEL_PATTERN,
  isChatMessage,
  isGitHubToken,
  type ChatMessage,
  type ChatStreamEvent,
} from '@/lib/copilot/protocol'

export const runtime = 'nodejs'
export const maxDuration = 60

function upstreamErrorMessage(status: number, model: string, detail?: string): string {
  if (status === 401) return 'A sessão do Copilot expirou. Reconecte sua conta do GitHub.'
  if (status === 403) return `Sua conta do Copilot não liberou o modelo "${model}". Escolha outro modelo na ficha do agente.`
  if (status === 404) return `O modelo "${model}" não está disponível para esta conta. Escolha outro na ficha do agente.`
  if (status === 429) return 'O Copilot limitou as requisições por agora. Aguarde alguns segundos e tente de novo.'
  if (status === 400) {
    if (detail?.toLowerCase().includes('requested model is not supported')) {
      return `O modelo "${model}" não é aceito pelo Copilot. Escolha outro na ficha do agente e tente este passo novamente.`
    }
    return detail
      ? `O Copilot recusou o pedido: ${detail}`
      : 'O Copilot recusou o pedido. Verifique o modelo e tente reduzir o contexto enviado.'
  }
  return `O Copilot não aceitou o pedido (código ${status}). Tente novamente ou troque o modelo do agente.`
}

async function upstreamErrorDetail(response: Response): Promise<string | undefined> {
  const data = (await response.json().catch(() => null)) as
    | { error?: { message?: unknown } | string; message?: unknown; detail?: unknown }
    | null
  const errorMessage =
    data?.error && typeof data.error === 'object' && typeof data.error.message === 'string'
      ? data.error.message
      : typeof data?.error === 'string'
        ? data.error
        : undefined
  const message =
    errorMessage ?? (typeof data?.message === 'string' ? data.message : undefined) ??
    (typeof data?.detail === 'string' ? data.detail : undefined)
  if (!message) return undefined

  const safeMessage = message.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 400)
  return safeMessage || undefined
}

export async function POST(req: Request) {
  const body = await readJsonObject(req)
  if (!body) return jsonNoStore({ error: 'Requisição inválida.' }, 400)

  const { token, model, messages } = body
  if (!isGitHubToken(token)) {
    return jsonNoStore({ error: 'Conexão do Copilot ausente. Reconecte sua conta do GitHub.' }, 401)
  }
  if (typeof model !== 'string' || !COPILOT_MODEL_PATTERN.test(model)) {
    return jsonNoStore({ error: 'Modelo inválido.' }, 400)
  }
  if (
    !Array.isArray(messages) ||
    messages.length === 0 ||
    messages.length > 40 ||
    !messages.every(isChatMessage)
  ) {
    return jsonNoStore({ error: 'Mensagens inválidas.' }, 400)
  }
  const clean: ChatMessage[] = messages.map((m) => ({ role: m.role, content: m.content }))

  let session
  try {
    session = await exchangeCopilotToken(token)
  } catch (error) {
    const { status, body: errorBody } = toErrorResponse(error, 'Não foi possível abrir uma sessão do Copilot.')
    return jsonNoStore(errorBody, status)
  }

  let upstream: Response
  try {
    upstream = await fetch(`${session.apiBase}/chat/completions`, {
      method: 'POST',
      headers: copilotHeaders(session.sessionToken),
      body: JSON.stringify({ model, messages: clean, stream: true }),
      cache: 'no-store',
      signal: req.signal,
    })
  } catch {
    return jsonNoStore({ error: 'Não foi possível alcançar o Copilot agora. Tente novamente.' }, 502)
  }

  const upstreamBody = upstream.body
  if (!upstream.ok || !upstreamBody) {
    const detail = upstream.status === 400 ? await upstreamErrorDetail(upstream) : undefined
    await upstream.body?.cancel().catch(() => {})
    const passthrough = upstream.status === 401 || upstream.status === 403 || upstream.status === 404 || upstream.status === 429
    return jsonNoStore(
      { error: upstreamErrorMessage(upstream.status, model, detail) },
      passthrough ? upstream.status : 502,
    )
  }

  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstreamBody.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      const send = (event: ChatStreamEvent) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
        } catch {
          // o cliente já encerrou a conexão
        }
      }

      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })

          let newline = buffer.indexOf('\n')
          while (newline !== -1) {
            const line = buffer.slice(0, newline).trim()
            buffer = buffer.slice(newline + 1)
            newline = buffer.indexOf('\n')

            if (!line.startsWith('data:')) continue
            const payload = line.slice(5).trim()
            if (!payload || payload === '[DONE]') continue

            let parsed: {
              choices?: Array<{ delta?: { content?: unknown } }>
              error?: { message?: unknown }
            }
            try {
              parsed = JSON.parse(payload)
            } catch {
              continue
            }
            if (parsed.error) {
              send({
                type: 'error',
                message:
                  typeof parsed.error.message === 'string'
                    ? parsed.error.message
                    : 'O Copilot devolveu um erro durante a resposta.',
              })
              continue
            }
            const delta = parsed.choices?.[0]?.delta?.content
            if (typeof delta === 'string' && delta.length > 0) {
              send({ type: 'delta', text: delta })
            }
          }
        }
        send({ type: 'done' })
      } catch {
        if (!req.signal.aborted) {
          send({ type: 'error', message: 'A resposta do Copilot foi interrompida antes do fim.' })
        }
      } finally {
        try {
          controller.close()
        } catch {
          // já fechado
        }
        reader.cancel().catch(() => {})
      }
    },
    cancel() {
      upstreamBody.cancel().catch(() => {})
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    },
  })
}
