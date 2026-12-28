'use client'

import { Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'

import { Modal } from './modal'
import { removeAgent, updateAgent } from './store'
import type { Agent, CopilotConnection } from './types'

const fieldClass =
  'w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-brand focus:ring-3 focus:ring-brand/20 disabled:bg-secondary disabled:text-muted-foreground'

type AgentDialogProps = {
  open: boolean
  agent: Agent | null
  connection: CopilotConnection | null
  onClose: () => void
  onOpenConnection: () => void
}

export function AgentDialog({ open, agent, connection, onClose, onOpenConnection }: AgentDialogProps) {
  const ids = {
    name: useId(),
    role: useId(),
    model: useId(),
    instructions: useId(),
    approval: useId(),
  }
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [model, setModel] = useState('')
  const [instructions, setInstructions] = useState('')
  const [approval, setApproval] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const loadedFor = useRef<string | null>(null)

  useEffect(() => {
    if (!open) {
      loadedFor.current = null
      return
    }
    if (!agent || loadedFor.current === agent.id) return
    loadedFor.current = agent.id
    setName(agent.name)
    setRole(agent.role)
    setModel(agent.model)
    setInstructions(agent.instructions)
    setApproval(agent.approval)
    setError(null)
    setConfirmRemove(false)
  }, [open, agent])

  const models = connection?.models ?? []
  const modelInList = models.some((item) => item.id === model)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!agent) return
    const nextName = name.trim()
    if (!nextName) {
      setError('Dê um nome ao agente para salvar a ficha.')
      return
    }
    let nextModel = model
    if (models.length > 0 && !modelInList) nextModel = models[0].id
    updateAgent(agent.id, {
      name: nextName,
      role: role.trim(),
      instructions: instructions.trim(),
      model: nextModel,
      approval,
    })
    onClose()
  }

  function handleRemove() {
    if (!agent) return
    if (!confirmRemove) {
      setConfirmRemove(true)
      return
    }
    removeAgent(agent.id)
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Ficha do agente"
      title={agent ? `${agent.name || 'Sem nome'}${agent.role ? ` · ${agent.role}` : ''}` : 'Agente'}
      description="As instruções abaixo são o que este agente recebe antes de cada entrega."
      footer={
        <>
          {agent ? (
            <Button
              type="button"
              variant={confirmRemove ? 'destructive' : 'ghost'}
              size="sm"
              onClick={handleRemove}
              onBlur={() => setConfirmRemove(false)}
            >
              <Trash2 />
              {confirmRemove ? 'Confirmar exclusão' : 'Excluir agente'}
            </Button>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" form="agent-form" size="sm">
              Salvar ficha
            </Button>
          </div>
        </>
      }
    >
      <form id="agent-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome" htmlFor={ids.name}>
            <input
              id={ids.name}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={fieldClass}
              placeholder="Ex.: Carla"
              autoComplete="off"
              required
            />
          </Field>
          <Field label="Cargo" htmlFor={ids.role}>
            <input
              id={ids.role}
              value={role}
              onChange={(event) => setRole(event.target.value)}
              className={fieldClass}
              placeholder="Ex.: Dev backend"
              autoComplete="off"
            />
          </Field>
        </div>

        <Field
          label="Modelo do Copilot"
          htmlFor={ids.model}
          hint={
            connection
              ? 'Modelos liberados pela sua conta. Troque se o agente errar o tom ou o formato.'
              : 'Conecte sua conta do GitHub Copilot para escolher o modelo.'
          }
        >
          <div className="flex items-center gap-2">
            <select
              id={ids.model}
              value={model}
              onChange={(event) => setModel(event.target.value)}
              className={fieldClass}
              disabled={models.length === 0}
            >
              {models.length === 0 ? <option value="">Conecte o Copilot para escolher</option> : null}
              {model && !modelInList ? <option value={model}>{model} (indisponível)</option> : null}
              {models.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.preview ? ' · prévia' : ''}
                </option>
              ))}
            </select>
            {!connection ? (
              <Button type="button" variant="outline" size="sm" onClick={onOpenConnection}>
                Conectar
              </Button>
            ) : null}
          </div>
        </Field>

        <label
          htmlFor={ids.approval}
          className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-secondary/60 px-3 py-2.5"
        >
          <input
            id={ids.approval}
            type="checkbox"
            checked={approval}
            onChange={(event) => setApproval(event.target.checked)}
            className="mt-0.5 size-4 accent-[var(--brand)]"
          />
          <span className="min-w-0">
            <span className="block text-[13px] font-medium text-foreground">Pedir minha revisão antes de seguir</span>
            <span className="mt-0.5 block text-[12.5px] leading-relaxed text-muted-foreground">
              A tarefa para neste agente. Você aprova a entrega ou pede ajustes antes do próximo passo.
            </span>
          </span>
        </label>

        <Field
          label="Instruções"
          htmlFor={ids.instructions}
          hint="Diga o papel, o que entregar e em que formato. O contexto dos passos anteriores é adicionado automaticamente."
        >
          <textarea
            id={ids.instructions}
            value={instructions}
            onChange={(event) => setInstructions(event.target.value)}
            rows={9}
            className={`${fieldClass} resize-y font-mono text-[12.5px] leading-relaxed`}
            placeholder="Você revisa o trabalho dos passos anteriores e lista achados por severidade…"
          />
        </Field>

        {error ? (
          <p role="alert" className="text-[13px] text-destructive">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  )
}

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string
  htmlFor: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-foreground">
        {label}
      </label>
      {children}
      {hint ? <p className="text-[12.5px] leading-relaxed text-muted-foreground">{hint}</p> : null}
    </div>
  )
}
