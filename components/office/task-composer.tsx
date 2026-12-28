'use client'

import { Play } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type TaskComposerProps = {
  agentsCount: number
  connected: boolean
  workspaceReady: boolean
  busy: boolean
  onCreate: (title: string, brief: string) => boolean
  onOpenConnection: () => void
}

const inputClass =
  'w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-brand focus:ring-3 focus:ring-brand/20 disabled:bg-secondary disabled:text-muted-foreground'

export function TaskComposer({
  agentsCount,
  connected,
  workspaceReady,
  busy,
  onCreate,
  onOpenConnection,
}: TaskComposerProps) {
  const ids = { title: useId(), brief: useId() }
  const [title, setTitle] = useState('')
  const [brief, setBrief] = useState('')

  let blocked: string | null = null
  if (!connected) blocked = 'Conecte o GitHub Copilot para os agentes poderem trabalhar.'
  else if (!workspaceReady) blocked = 'Escolha e autorize um diretório para Microservico, Frontend e BFF antes de iniciar.'
  else if (agentsCount === 0) blocked = 'Contrate ao menos um agente no andar para montar a fila.'
  else if (busy) blocked = 'Uma tarefa já está em execução. Espere terminar ou cancele antes de começar outra.'

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (blocked) return
    if (!title.trim() || !brief.trim()) return
    const created = onCreate(title.trim(), brief.trim())
    if (created) {
      setTitle('')
      setBrief('')
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mx-5 mt-3 flex flex-col gap-3 rounded-lg border border-border bg-secondary/50 p-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.title} className="text-[13px] font-medium text-foreground">
          Título da tarefa
        </label>
        <input
          id={ids.title}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          disabled={!!blocked}
          required
          maxLength={160}
          autoComplete="off"
          placeholder="Ex.: Sistema de reservas de salas de reunião"
          className={inputClass}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.brief} className="text-[13px] font-medium text-foreground">
          Briefing
        </label>
        <textarea
          id={ids.brief}
          value={brief}
          onChange={(event) => setBrief(event.target.value)}
          disabled={!!blocked}
          required
          rows={4}
          maxLength={20000}
          placeholder="O que precisa ser construído, para quem, com quais restrições e o que já existe."
          className={cn(inputClass, 'resize-y leading-relaxed')}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={cn('max-w-prose text-[12.5px] leading-relaxed text-muted-foreground', blocked && 'text-warning-foreground')}>
          {blocked ?? `Os ${agentsCount === 1 ? 'passo' : `${agentsCount} passos`} rodam em sequência, na ordem do andar.`}
          {!connected && blocked ? (
            <>
              {' '}
              <button
                type="button"
                onClick={onOpenConnection}
                className="font-semibold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 rounded"
              >
                Conectar
              </button>
            </>
          ) : null}
        </p>
        <Button type="submit" size="lg" disabled={!!blocked}>
          <Play />
          Iniciar tarefa
        </Button>
      </div>
    </form>
  )
}
