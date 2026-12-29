'use client'

import { ChevronDown, Plus, UserPlus } from 'lucide-react'

import { AgentAvatar } from './agent-avatar'
import { AGENT_PRESETS, CUSTOM_PRESET, type AgentPreset } from './presets'
import { Panel, PanelHeader } from './panel'
import type { Agent, CopilotConnection } from './types'

type HirePanelProps = {
  agents: Agent[]
  connection: CopilotConnection | null
  onHire: (preset: AgentPreset) => void
  onEdit: (id: string) => void
  onAddToPipeline: (id: string) => void
  busy: boolean
  onOpenConnection: () => void
}

export function HirePanel({ agents, connection, onHire, onEdit, onAddToPipeline, busy, onOpenConnection }: HirePanelProps) {
  return (
    <Panel aria-labelledby="hire-title" className="h-full">
      <PanelHeader
        titleId="hire-title"
        eyebrow="Equipe"
        title="Agentes do squad"
      />

      {!connection ? (
        <div className="mx-5 mt-3 rounded-lg border border-warning bg-warning-soft px-3 py-2.5 text-[13px] leading-relaxed text-warning-foreground">
          Os agentes só trabalham com o Copilot conectado.{' '}
          <button type="button" onClick={onOpenConnection} className="font-semibold underline underline-offset-4">
            Conectar agora
          </button>
        </div>
      ) : null}

      {agents.length === 0 ? (
        <p className="px-5 pt-4 text-[13px] text-muted-foreground">Nenhum agente no squad.</p>
      ) : (
        <ul aria-label="Lista de agentes do squad" className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2 border-t border-border px-4 pt-4">
          {agents.map((agent) => (
            <li key={agent.id} className="relative">
              <button type="button" onClick={() => onEdit(agent.id)} aria-label={`Abrir ficha de ${agent.name}`} className="group flex h-full w-full min-w-0 flex-col items-center gap-2 rounded-lg border border-border bg-card px-2 py-3 text-center transition-colors hover:border-brand hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/40">
                <span className="transition-transform group-hover:scale-105">
                  <AgentAvatar name={agent.name} />
                </span>
                <span className="min-w-0 w-full">
                  <span className="block truncate text-[13px] font-semibold text-foreground">{agent.name}</span>
                  <span className="mt-0.5 block min-h-8 text-[11px] leading-snug text-muted-foreground">{agent.role || 'Sem cargo'}</span>
                  {agent.inPipeline === false ? <span className="block text-[11px] text-muted-foreground">Fora do pipeline</span> : null}
                </span>
              </button>
              {agent.inPipeline === false ? (
                <button type="button" onClick={() => onAddToPipeline(agent.id)} disabled={busy} title={busy ? 'Aguarde a tarefa em execução.' : 'Adicionar ao pipeline'} aria-label={`Adicionar ${agent.name} ao pipeline`} className="absolute right-1 top-1 grid size-8 place-items-center rounded-md border border-border bg-card text-brand hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-50">
                  <Plus aria-hidden className="size-4" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 border-t border-border px-5 py-4">
        <button
          type="button"
          onClick={() => onHire(CUSTOM_PRESET)}
          className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-[13px] font-medium text-primary-foreground hover:opacity-90 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <UserPlus aria-hidden className="size-4" /> Criar agente
        </button>
      </div>

      <details className="group border-t border-border">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 text-[13px] font-medium text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/40">
          <span className="inline-flex items-center gap-2"><Plus aria-hidden className="size-4" /> Importar agente pré-criado</span>
          <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
        </summary>
      <ul aria-label="Modelos de agentes" className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2 px-4 pb-4">
        {AGENT_PRESETS.map((preset) => (
          <li key={preset.key}>
            <button
              type="button"
              onClick={() => onHire(preset)}
              aria-describedby={`agent-description-${preset.key}`}
              title={firstLine(preset.instructions)}
              className="group flex h-full w-full min-w-0 flex-col items-center gap-2 rounded-lg border border-border bg-card px-2 py-3 text-center transition-colors hover:border-brand hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/40"
            >
              <span className="transition-transform group-hover:scale-105">
                <AgentAvatar name={preset.name} showAdd />
              </span>
              <span className="min-w-0 w-full">
                <span className="block truncate text-[13px] font-semibold text-foreground">{preset.name}</span>
                <span className="mt-0.5 block min-h-8 text-[11px] leading-snug text-muted-foreground">
                  {preset.role}
                </span>
              </span>
              <span id={`agent-description-${preset.key}`} className="sr-only">{firstLine(preset.instructions)}</span>
            </button>
          </li>
        ))}
      </ul>
      </details>
    </Panel>
  )
}

function firstLine(text: string): string {
  return text.split('\n')[0] ?? ''
}
