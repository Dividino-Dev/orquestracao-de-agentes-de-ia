'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Columns3, Rows3 } from 'lucide-react'

import { AgentDialog } from './agent-dialog'
import { ConnectDialog } from './connect-dialog'
import { FloorPanel, type DeskStatus } from './floor-panel'
import { HirePanel } from './hire-panel'
import type { AgentPreset } from './presets'
import { SiteHeader } from './site-header'
import {
  addAgent,
  clearAgents,
  flushOffice,
  initializeOffice,
  moveAgent,
  moveAgentTo,
  setAgentPipeline,
  useOffice,
  useOfficePersistenceError,
} from './store'
import { TaskBoardPanel, TaskHistoryPanel } from './tasks-panel'
import type { Agent } from './types'

export function OfficeApp() {
  const office = useOffice()
  const persistenceError = useOfficePersistenceError()
  const [hydrated, setHydrated] = useState(false)
  const [layout, setLayout] = useState<'columns' | 'wide-pipeline'>('wide-pipeline')
  const [connectOpen, setConnectOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [newAgent, setNewAgent] = useState<Agent | null>(null)
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [squadName, setSquadName] = useState('Escritório')
  const [navigationError, setNavigationError] = useState('')
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    let active = true
    initializeOffice()
      .catch(() => {})
      .finally(() => {
        if (active) setHydrated(true)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const squadId = new URLSearchParams(window.location.search).get('squad')
    fetch(`/api/office?squadId=${encodeURIComponent(squadId || 'main')}`, { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((data: { squadName?: string } | null) => { if (data?.squadName) setSquadName(data.squadName) })
      .catch(() => {})
  }, [])

  const connection = office.connection
  const pipelineAgents = office.agents.filter((agent) => agent.inPipeline !== false)
  const busy = office.tasks.some((task) => task.status === 'running')

  const pipelineTask =
    office.tasks.find((task) => task.id === selectedTaskId) ??
    office.tasks.find((task) => task.status === 'running' || task.status === 'awaiting_approval') ??
    office.tasks[0]

  const deskStatus = useMemo(() => {
    const map: Record<string, DeskStatus> = Object.fromEntries(
      office.agents.map((agent) => [agent.id, 'pending']),
    )
    for (const step of pipelineTask?.steps ?? []) {
      switch (step.status) {
        case 'done':
          map[step.agentId] = 'passed'
          break
        case 'failed':
          map[step.agentId] = 'failed'
          break
        case 'working':
          map[step.agentId] = 'working'
          break
        case 'awaiting_approval':
          map[step.agentId] = 'review'
          break
        default:
          map[step.agentId] = 'pending'
      }
    }
    return map
  }, [office.agents, pipelineTask])

  const editingAgent = newAgent ?? (editingId ? (office.agents.find((agent) => agent.id === editingId) ?? null) : null)

  function handleHire(preset: AgentPreset) {
    setNewAgent({
      id: `draft-${Date.now()}`,
      createdAt: Date.now(),
      name: preset.name || `Agente ${office.agents.length + 1}`,
      role: preset.role,
      instructions: preset.instructions,
      approval: preset.approval,
      directoryAccess: { enabled: false, spaces: [], directories: [] },
      model: connection?.models[0]?.id ?? '',
      workspaceSpaces: [],
    })
  }

  function openConnection() {
    setConnectOpen(true)
  }

  async function returnToSquads() {
    setLeaving(true)
    setNavigationError('')
    try {
      await flushOffice()
      window.location.assign('/')
    } catch {
      setNavigationError('Não foi possível salvar o escritório. Verifique a conexão com o banco antes de sair.')
      setLeaving(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1340px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
      {persistenceError ? (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-card px-4 py-3 text-sm text-destructive">
          {persistenceError}
        </div>
      ) : null}
      <SiteHeader connection={connection} onOpenConnection={openConnection} />

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={returnToSquads} disabled={!hydrated || leaving || office.tasks.some((task) => task.status === 'running')} title={office.tasks.some((task) => task.status === 'running') ? 'Aguarde a tarefa em execução' : 'Voltar aos squads'} className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-secondary disabled:opacity-50">
          <ArrowLeft aria-hidden className="size-4" /> Squads
        </button>
        <span aria-hidden className="text-muted-foreground">/</span>
        <span className="min-w-0 break-words text-sm font-semibold">{squadName}</span>
      </div>
      {navigationError ? <p role="alert" className="text-sm text-destructive">{navigationError}</p> : null}

      {!hydrated ? (
        <div className="rounded-xl border border-dashed border-border-strong bg-card/60 px-5 py-10 text-center text-[13px] text-muted-foreground">
          Abrindo o escritório…
        </div>
      ) : (
        <>
          <nav aria-label="Layout da página" className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[12px] font-medium text-muted-foreground">Área de trabalho</p>
            <div role="group" aria-label="Visualização dos painéis" className="inline-flex rounded-lg border border-border bg-card p-1">
              <button
                type="button"
                aria-pressed={layout === 'columns'}
                onClick={() => setLayout('columns')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 ${
                  layout === 'columns'
                    ? 'bg-brand text-brand-foreground'
                    : 'text-foreground hover:bg-secondary'
                }`}
              >
                <Columns3 aria-hidden className="size-3.5" />
                Em coluna
              </button>
              <button
                type="button"
                aria-pressed={layout === 'wide-pipeline'}
                onClick={() => setLayout('wide-pipeline')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 ${
                  layout === 'wide-pipeline'
                    ? 'bg-brand text-brand-foreground'
                    : 'text-foreground hover:bg-secondary'
                }`}
              >
                <Rows3 aria-hidden className="size-3.5" />
                Em linha
              </button>
            </div>
          </nav>

          <main
            className={`grid grid-cols-1 gap-4 ${
              layout === 'wide-pipeline'
                ? 'lg:grid-cols-2 lg:items-stretch'
                : 'lg:grid-cols-[220px_repeat(3,minmax(0,1fr))] lg:items-start'
            }`}
          >
            <div
              className={`min-w-0 ${
                layout === 'wide-pipeline' ? 'order-1 lg:col-start-1 lg:row-start-1' : ''
              }`}
            >
              <HirePanel agents={office.agents} connection={connection} onHire={handleHire} onEdit={setEditingId} onAddToPipeline={(id) => setAgentPipeline(id, true)} busy={busy} onOpenConnection={openConnection} />
            </div>
            <div
              className={`min-w-0 ${
                layout === 'wide-pipeline' ? 'order-3 lg:col-span-2 lg:col-start-1 lg:row-start-2' : ''
              }`}
            >
              <FloorPanel
                agents={pipelineAgents}
                deskStatus={deskStatus}
                onMove={moveAgent}
                onReorder={moveAgentTo}
                onEdit={setEditingId}
                onRemoveFromPipeline={(id) => setAgentPipeline(id, false)}
                onClear={clearAgents}
                busy={busy}
                orientation={layout === 'wide-pipeline' ? 'horizontal' : 'vertical'}
              />
            </div>
            <div
              className={`min-w-0 ${
                layout === 'wide-pipeline' ? 'order-4 lg:col-span-2 lg:col-start-1 lg:row-start-3' : ''
              }`}
            >
              <TaskHistoryPanel
                tasks={office.tasks}
                selectedId={selectedTaskId}
                onSelect={setSelectedTaskId}
              />
            </div>
            <div
              className={`min-w-0 ${
                layout === 'wide-pipeline' ? 'order-2 lg:col-start-2 lg:row-start-1' : ''
              }`}
            >
              <TaskBoardPanel
                tasks={office.tasks}
                agentsCount={pipelineAgents.length}
                connection={connection}
                onSelect={setSelectedTaskId}
                onOpenConnection={openConnection}
              />
            </div>
          </main>
        </>
      )}

      <footer className="mt-auto border-t border-border-strong pt-3 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
        Contexto dos arquivos é enviado ao GitHub Copilot; alterações só são gravadas localmente após aprovação
      </footer>

      <AgentDialog
        open={!!editingAgent}
        agent={editingAgent}
        connection={connection}
        onClose={() => { setEditingId(null); setNewAgent(null) }}
        onCreate={newAgent ? (agent) => {
          const { id, createdAt, ...input } = agent
          addAgent(input)
        } : undefined}
        onOpenConnection={() => {
          setEditingId(null)
          setNewAgent(null)
          setConnectOpen(true)
        }}
      />
      <ConnectDialog open={connectOpen} connection={connection} onClose={() => setConnectOpen(false)} />
    </div>
  )
}
