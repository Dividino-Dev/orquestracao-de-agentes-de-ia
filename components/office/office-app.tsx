'use client'

import { useEffect, useMemo, useState } from 'react'

import { AgentDialog } from './agent-dialog'
import { ConnectDialog } from './connect-dialog'
import { FloorPanel, type DeskStatus } from './floor-panel'
import { HirePanel } from './hire-panel'
import type { AgentPreset } from './presets'
import { RepositoryPanel } from './repository-panel'
import { SiteHeader } from './site-header'
import { addAgent, moveAgent, moveAgentTo, useOffice } from './store'
import { TasksPanel } from './tasks-panel'
import { initializeWorkspace, useWorkspace } from './workspace'

export function OfficeApp() {
  const office = useOffice()
  const workspace = useWorkspace()
  const [hydrated, setHydrated] = useState(false)
  const [connectOpen, setConnectOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)

  useEffect(() => {
    void initializeWorkspace().finally(() => setHydrated(true))
  }, [])

  const connection = office.connection

  const deskStatus = useMemo(() => {
    const map: Record<string, DeskStatus> = {}
    const liveTask = office.tasks.find(
      (task) => task.status === 'running' || task.status === 'awaiting_approval',
    )
    if (!liveTask) return map
    for (const step of liveTask.steps) {
      if (step.status === 'working') map[step.agentId] = 'working'
      else if (step.status === 'awaiting_approval') map[step.agentId] = 'review'
    }
    return map
  }, [office.tasks])

  const editingAgent = editingId ? (office.agents.find((agent) => agent.id === editingId) ?? null) : null

  function handleHire(preset: AgentPreset) {
    const id = addAgent({
      name: preset.name || `Agente ${office.agents.length + 1}`,
      role: preset.role,
      instructions: preset.instructions,
      approval: preset.approval,
      model: connection?.models[0]?.id ?? '',
    })
    setEditingId(id)
  }

  function openConnection() {
    setConnectOpen(true)
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1240px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
      <SiteHeader connection={connection} onOpenConnection={openConnection} />

      {!hydrated ? (
        <div className="rounded-xl border border-dashed border-border-strong bg-card/60 px-5 py-10 text-center text-[13px] text-muted-foreground">
          Abrindo o escritório…
        </div>
      ) : (
        <main className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
          <div className="min-w-0">
            <div className="flex flex-col gap-4">
              <RepositoryPanel />
              <HirePanel connection={connection} onHire={handleHire} onOpenConnection={openConnection} />
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <FloorPanel
              agents={office.agents}
              deskStatus={deskStatus}
              onMove={moveAgent}
              onReorder={moveAgentTo}
              onEdit={setEditingId}
            />
            <TasksPanel
              tasks={office.tasks}
              agentsCount={office.agents.length}
              connection={connection}
              workspaceReady={!!workspace.handle && workspace.permission === 'granted'}
              selectedId={selectedTaskId}
              onSelect={setSelectedTaskId}
              onOpenConnection={openConnection}
            />
          </div>
        </main>
      )}

      <footer className="mt-auto border-t border-border-strong pt-3 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
        Contexto dos arquivos é enviado ao GitHub Copilot; alterações só são gravadas localmente após aprovação
      </footer>

      <AgentDialog
        open={!!editingAgent}
        agent={editingAgent}
        connection={connection}
        onClose={() => setEditingId(null)}
        onOpenConnection={() => {
          setEditingId(null)
          setConnectOpen(true)
        }}
      />
      <ConnectDialog open={connectOpen} connection={connection} onClose={() => setConnectOpen(false)} />
    </div>
  )
}
