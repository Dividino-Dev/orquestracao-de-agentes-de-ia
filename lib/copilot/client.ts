import type { ChatMessage, ChatStreamEvent } from './protocol'

export class CopilotChatError extends Error {}

type StreamArgs = {
  token: string
  model: string
  messages: ChatMessage[]
  signal?: AbortSignal
  onDelta: (text: string) => void
}

// Conversa com o Copilot através da nossa rota de servidor, que faz o streaming em NDJSON.
export async function streamCopilotChat({ token, model, messages, signal, onDelta }: StreamArgs): Promise<void> {
  let res: Response
  try {
    res = await fetch('/api/copilot/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, model, messages }),
      signal,
      cache: 'no-store',
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new CopilotChatError('Sem resposta do servidor. Verifique a conexão e tente novamente.')
  }

  if (!res.ok) {
    let message = 'Não foi possível falar com o Copilot agora.'
    try {
      const data = (await res.json()) as { error?: unknown }
      if (typeof data.error === 'string' && data.error.trim()) message = data.error
    } catch {
      // corpo não-JSON: mantém a mensagem padrão
    }
    throw new CopilotChatError(message)
  }
  if (!res.body) throw new CopilotChatError('O Copilot respondeu sem conteúdo.')

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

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
        if (!line) continue

        let event: ChatStreamEvent
        try {
          event = JSON.parse(line) as ChatStreamEvent
        } catch {
          continue
        }
        if (event.type === 'delta') {
          onDelta(event.text)
        } else if (event.type === 'error') {
          throw new CopilotChatError(event.message || 'O Copilot devolveu um erro durante a resposta.')
        }
      }
    }
  } catch (error) {
    reader.cancel().catch(() => {})
    throw error
  } finally {
    reader.releaseLock()
  }
}
