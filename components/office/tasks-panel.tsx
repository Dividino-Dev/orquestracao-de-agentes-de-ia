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

type TasksPanelProps = {
  tasks: Task[]
  agentsCount: number
  connection: CopilotConnection | null
  workspaceReady: boolean
  selectedId: string | null
  onSelect: (id: string | null) => void
  onOpenConnection: () => void
}

export function TasksPanel({
  tasks,
  agentsCount,
  connection,
  workspaceReady,
  selectedId,
  onSelect,
  onOpenConnection,
}: TasksPanelProps) {
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null)
  const busy = tasks.some((task) => task.status === 'running')

  function handleCreate(title: string, brief: string): boolean {
    const id = createTask({ title, brief })
    if (!id) return false
    onSelect(id)
    void runTask(id)
    return true
  }

  return (
    <Panel aria-labelledby="tasks-title">
      <PanelHeader
        titleId="tasks-title"
        eyebrow="Quadro de tarefas"
        title="Trabalho em andamento"
        hint="Descreva o que precisa ser feito. O briefing entra pelo primeiro agente e cada entrega vira a entrada do próximo."
        aside={
          tasks.length > 0 ? (
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
              {tasks.length === 1 ? '1 tarefa' : `${tasks.length} tarefas`}
            </span>
          ) : null
        }
      />

      <TaskComposer
        agentsCount={agentsCount}
        connected={!!connection}
        workspaceReady={workspaceReady}
        busy={busy}
        onCreate={handleCreate}
        onOpenConnection={onOpenConnection}
      />

      {tasks.length === 0 ? (
        <p className="mx-5 mb-5 mt-3 text-[13px] leading-relaxed text-muted-foreground">
          Nenhuma tarefa ainda. A primeira entrega aparece aqui passo a passo, com o texto de cada agente enquanto é
          escrito.
        </p>
      ) : (
        <ul className="mt-4 flex flex-col divide-y divide-border border-t border-border">
          {tasks.map((task) => {
            const open = task.id === selectedId
            const doneCount = task.steps.filter((step) => step.status === 'done').length
            return (
              <li key={task.id}>
                <div className="flex items-start gap-2 px-5 py-3">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={`task-body-${task.id}`}
                    onClick={() => onSelect(open ? null : task.id)}
                    className="flex min-w-0 flex-1 items-start gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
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

                  {task.status === 'running' ? (
                    <Button type="button" variant="outline" size="xs" onClick={() => cancelRun(task.id)}>
                      <Square className="size-3" />
                      Cancelar
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant={confirmingDeleteId === task.id ? 'destructive' : 'ghost'}
                    size="sm"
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
                    {confirmingDeleteId === task.id ? 'Confirmar exclusão' : 'Excluir tarefa'}
                  </Button>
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
