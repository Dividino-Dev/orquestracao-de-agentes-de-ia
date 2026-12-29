'use client'

import { FolderOpen, FolderSync, Loader2, Trash2, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'

import { Modal } from './modal'
import { removeAgent, updateAgent } from './store'
import type { Agent, AgentDirectoryAccess, CopilotConnection } from './types'
import { chooseAgentDirectory, requestAgentDirectoryAccess, saveAgentDirectory } from './workspace'

const fieldClass =
  'w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-brand focus:ring-3 focus:ring-brand/20 disabled:bg-secondary disabled:text-muted-foreground'

type AgentDialogProps = {
  open: boolean
  agent: Agent | null
  connection: CopilotConnection | null
  onClose: () => void
  onOpenConnection: () => void
  onCreate?: (agent: Agent) => void
}

export function AgentDialog({ open, agent, connection, onClose, onOpenConnection, onCreate }: AgentDialogProps) {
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
  const [directoryAccess, setDirectoryAccess] = useState<AgentDirectoryAccess>({ enabled: false, spaces: [], directories: [] })
  const [directoryBusy, setDirectoryBusy] = useState(false)
  const pendingHandles = useRef(new Map<string, FileSystemDirectoryHandle>())
  const [error, setError] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<0 | 1 | 2>(0)
  const loadedFor = useRef<string | null>(null)

  useEffect(() => {
    if (!open) {
      loadedFor.current = null
      setConfirmRemove(0)
      return
    }
    if (!agent || loadedFor.current === agent.id) return
    loadedFor.current = agent.id
    setName(agent.name)
    setRole(agent.role)
    setModel(agent.model)
    setInstructions(agent.instructions)
    setApproval(agent.approval)
    setDirectoryAccess(agent.directoryAccess
      ? { ...agent.directoryAccess, enabled: agent.directoryAccess.enabled && (agent.directoryAccess.legacyAreasDismissed || agent.directoryAccess.directories.length > 0 || agent.directoryAccess.spaces.length === 0) }
      : { enabled: false, spaces: [], directories: [] })
    pendingHandles.current.clear()
    setError(null)
    setConfirmRemove(0)
  }, [open, agent])

  const models = connection?.models ?? []
  const modelInList = models.some((item) => item.id === model)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!agent) return
    const nextName = name.trim()
    if (!nextName) {
      setError('Dê um nome ao agente para salvar a ficha.')
      return
    }
    let nextModel = model
    if (models.length > 0 && !modelInList) nextModel = models[0].id
    setDirectoryBusy(true)
    setError(null)
    try {
      for (const directory of directoryAccess.directories) {
        const handle = pendingHandles.current.get(directory.id)
        if (handle) await saveAgentDirectory(directory.id, handle)
      }
      const patch = {
        name: nextName,
        role: role.trim(),
        instructions: instructions.trim(),
        model: nextModel,
        approval,
        directoryAccess: { ...directoryAccess, legacyAreasDismissed: true },
      }
      if (onCreate) onCreate({ ...agent, ...patch })
      else updateAgent(agent.id, patch)
      for (const directory of agent.directoryAccess?.directories ?? []) {
        if (!directoryAccess.directories.some((item) => item.id === directory.id)) {
          await saveAgentDirectory(directory.id, null)
        }
      }
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível salvar os diretórios.')
    } finally {
      setDirectoryBusy(false)
    }
  }

  async function addDirectory() {
    setDirectoryBusy(true)
    setError(null)
    try {
      const handle = await chooseAgentDirectory()
      const id = crypto.randomUUID()
      pendingHandles.current.set(id, handle)
      setDirectoryAccess((current) => ({
        ...current,
        directories: [...current.directories, { id, name: handle.name, description: '' }],
      }))
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
        setError(reason instanceof Error ? reason.message : 'Não foi possível selecionar o diretório.')
      }
    } finally {
      setDirectoryBusy(false)
    }
  }

  async function reauthorizeDirectory(id: string) {
    setDirectoryBusy(true)
    setError(null)
    try {
      const directory = directoryAccess.directories.find((item) => item.id === id)
      await requestAgentDirectoryAccess(id, directory?.write ? 'readwrite' : 'read')
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
        setError(reason instanceof Error ? reason.message : 'Não foi possível autorizar o diretório.')
      }
    } finally {
      setDirectoryBusy(false)
    }
  }

  async function setDirectoryWrite(id: string, write: boolean) {
    setError(null)
    if (write) {
      setDirectoryBusy(true)
      try {
        await requestAgentDirectoryAccess(id, 'readwrite', pendingHandles.current.get(id))
      } catch (reason) {
        if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
          setError(reason instanceof Error ? reason.message : 'Não foi possível autorizar a gravação no diretório.')
        }
        return
      } finally {
        setDirectoryBusy(false)
      }
    }
    setDirectoryAccess((current) => ({
      ...current,
      directories: current.directories.map((item) => item.id === id ? { ...item, write } : item),
    }))
  }

  function handleRemove() {
    if (!agent) return
    if (confirmRemove < 2) {
      setConfirmRemove(confirmRemove === 0 ? 1 : 2)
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
          {confirmRemove === 2 ? (
            <p role="alert" className="w-full text-[13px] text-destructive">
              Esta ação excluirá o agente do squad, não apenas o retirará do pipeline. O histórico das tarefas será mantido.
            </p>
          ) : null}
          {agent && !onCreate ? (
            <Button
              type="button"
              variant={confirmRemove > 0 ? 'destructive' : 'ghost'}
              size="sm"
              onClick={handleRemove}
            >
              <Trash2 />
              {confirmRemove === 2 ? 'Excluir definitivamente' : confirmRemove === 1 ? 'Confirmar exclusão' : 'Excluir agente'}
            </Button>
          ) : null}
          {confirmRemove > 0 ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirmRemove(0)}>
              Voltar
            </Button>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" form="agent-form" size="sm" disabled={directoryBusy}>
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

        <div className="flex flex-col gap-3 border-t border-border pt-4">
          <label className="flex cursor-pointer items-start gap-3 text-[13px] font-medium text-foreground">
            <input
              type="checkbox"
              checked={directoryAccess.enabled}
              onChange={(event) => setDirectoryAccess((current) => ({ ...current, enabled: event.target.checked }))}
              className="mt-0.5 size-4 accent-brand"
            />
            Permitir que este agente leia diretórios
          </label>
          {directoryAccess.enabled ? (
            <>
              <p className="text-[12px] text-muted-foreground">A gravação exige autorização e revisão. Entregas anteriores continuam disponíveis aos agentes seguintes.</p>
              {directoryAccess.directories.map((directory) => (
                <div key={directory.id} className="flex flex-col gap-2 border-t border-border pt-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <FolderOpen className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 break-all text-[13px]">{directory.name}</span>
                    {!pendingHandles.current.has(directory.id) ? (
                      <Button type="button" size="icon-xs" variant="ghost" title="Reautorizar leitura" aria-label={`Reautorizar ${directory.name}`} disabled={directoryBusy} onClick={() => void reauthorizeDirectory(directory.id)}><FolderSync /></Button>
                    ) : null}
                    <Button type="button" size="icon-xs" variant="ghost" title="Remover diretório" aria-label={`Remover ${directory.name}`} disabled={directoryBusy} onClick={() => setDirectoryAccess((current) => ({
                      ...current,
                      directories: current.directories.filter((item) => item.id !== directory.id),
                    }))}><X /></Button>
                  </div>
                  <input aria-label={`Descrição de ${directory.name}`} value={directory.description} maxLength={500} placeholder="Descrição do diretório" className={fieldClass} onChange={(event) => setDirectoryAccess((current) => ({
                    ...current,
                    directories: current.directories.map((item) => item.id === directory.id ? { ...item, description: event.target.value } : item),
                  }))} />
                  <label className="flex items-center gap-2 text-[12px] text-foreground">
                    <input type="checkbox" checked={directory.write === true} disabled={directoryBusy} className="size-4 accent-brand" onChange={(event) => void setDirectoryWrite(directory.id, event.target.checked)} />
                    Permitir gravação em {directory.name}
                  </label>
                </div>
              ))}
              <Button type="button" size="sm" variant="outline" className="self-start" disabled={directoryBusy || directoryAccess.directories.length >= 10} onClick={() => void addDirectory()}>
                {directoryBusy ? <Loader2 className="animate-spin" /> : <FolderOpen />}
                Adicionar diretório de leitura
              </Button>
            </>
          ) : null}
        </div>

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
