'use client'

import { ChevronRight, Square, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { relativeTime } from './format'
import { Panel, PanelHeader } from './panel'
import { cancelRun, runTask } from './run'
import { createTask, removeTask } from './store'
import { StatusPill, taskTone } from './status-pill'
import { TaskComposer } from './task-composer'
import { TaskDetail } from './task-detail'
import { TASK_STATUS_LABEL, type CopilotConnection, type Task } from './types'

type TaskBoardPanelProps = {
  tasks: Task[]
  agentsCount: number
  connection: CopilotConnection | null
  workspaceReady: boolean
  onSelect: (id: string | null) => void
  onOpenConnection: () => void
}

export function TaskBoardPanel({
  tasks,
  agentsCount,
  connection,
  workspaceReady,
  onSelect,
  onOpenConnection,
}: TaskBoardPanelProps) {
  const busy = tasks.some((task) => task.status === 'running')

  function handleCreate(title: string, brief: string): boolean {
    const id = createTask({ title, brief })
    if (!id) return false
    onSelect(id)
    void runTask(id)
    return true
  }

  return (
    <Panel aria-labelledby="task-board-title">
      <PanelHeader
        titleId="task-board-title"
        eyebrow="Quadro de tarefa"
        title="Nova tarefa"
        hint="Descreva o trabalho para iniciar o fluxo pelos agentes na ordem do pipeline."
      />
      <TaskComposer
        agentsCount={agentsCount}
        connected={!!connection}
        workspaceReady={workspaceReady}
        busy={busy}
        onCreate={handleCreate}
        onOpenConnection={onOpenConnection}
      />
    </Panel>
  )
}

type TaskHistoryPanelProps = {
  tasks: Task[]
  selectedId: string | null
  onSelect: (id: string | null) => void
}

export function TaskHistoryPanel({ tasks, selectedId, onSelect }: TaskHistoryPanelProps) {
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null)
  const busy = tasks.some((task) => task.status === 'running')

  return (
    <Panel aria-labelledby="task-history-title">
      <PanelHeader
        titleId="task-history-title"
        eyebrow="Histórico e tarefa em execução"
        title="Histórico de tarefas"
        hint="Acompanhe a execução atual e abra uma tarefa para ver as entregas de cada etapa."
        aside={
          tasks.length > 0 ? (
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
              {tasks.length === 1 ? '1 tarefa' : `${tasks.length} tarefas`}
            </span>
          ) : null
        }
      />

      {tasks.length === 0 ? (
        <p className="px-5 pb-5 pt-3 text-[13px] leading-relaxed text-muted-foreground">
          Nenhuma tarefa no histórico. As tarefas iniciadas no quadro aparecerão aqui.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col divide-y divide-border border-t border-border">
          {tasks.map((task) => {
            const open = task.id === selectedId
            const doneCount = task.steps.filter((step) => step.status === 'done').length
            return (
              <li key={task.id}>
                <div className="flex min-w-0 flex-col gap-2 px-4 py-3">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={`task-body-${task.id}`}
                    onClick={() => onSelect(open ? null : task.id)}
                    className="flex min-w-0 items-start gap-2 rounded-md text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                  >
                    <ChevronRight
                      aria-hidden
                      className={cn(
                        'mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform',
                        open && 'rotate-90',
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="break-words text-sm font-medium text-foreground">{task.title}</span>
                        <StatusPill tone={taskTone(task.status)}>{TASK_STATUS_LABEL[task.status]}</StatusPill>
                      </span>
                      <span className="mt-1 block font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                        {doneCount}/{task.steps.length} passos · {relativeTime(task.updatedAt)}
                      </span>
                    </span>
                  </button>

                  <div className="flex flex-wrap justify-end gap-1">
                    {task.status === 'running' ? (
                      <Button type="button" variant="outline" size="xs" onClick={() => cancelRun(task.id)}>
                        <Square className="size-3" />
                        Cancelar
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant={confirmingDeleteId === task.id ? 'destructive' : 'ghost'}
                      size="xs"
                      onClick={() => {
                        if (confirmingDeleteId === task.id) {
                          removeTask(task.id)
                          setConfirmingDeleteId(null)
                        } else {
                          setConfirmingDeleteId(task.id)
                        }
                      }}
                      onBlur={() => {
                        if (confirmingDeleteId === task.id) setConfirmingDeleteId(null)
                      }}
                      disabled={task.status === 'running'}
                      aria-label={`Excluir tarefa ${task.title}`}
                    >
                      <Trash2 />
                      {confirmingDeleteId === task.id ? 'Confirmar exclusão' : 'Excluir'}
                    </Button>
                  </div>
                </div>

                {open ? (
                  <div id={`task-body-${task.id}`}>
                    <TaskDetail task={task} busy={busy} />
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
