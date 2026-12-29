'use client'

import {
  ArrowDown,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  Eye,
  Loader2,
  Trash2,
  UserRoundMinus,
  X,
} from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { AgentAvatar } from './agent-avatar'
import { stepIndex } from './format'
import { Panel, PanelHeader } from './panel'
import type { Agent } from './types'

export type DeskStatus = 'working' | 'review' | 'passed' | 'failed' | 'pending'

type FloorPanelProps = {
  agents: Agent[]
  deskStatus: Record<string, DeskStatus>
  onMove: (id: string, offset: -1 | 1) => void
  onReorder: (id: string, targetId: string) => void
  onEdit: (id: string) => void
  onRemoveFromPipeline: (id: string) => void
  onClear: () => void
  busy: boolean
  orientation?: 'vertical' | 'horizontal'
}

export function FloorPanel({
  agents,
  deskStatus,
  onMove,
  onReorder,
  onEdit,
  onRemoveFromPipeline,
  onClear,
  busy,
  orientation = 'vertical',
}: FloorPanelProps) {
  const horizontal = orientation === 'horizontal'
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const [confirmClear, setConfirmClear] = useState<0 | 1 | 2>(0)

  return (
    <Panel aria-labelledby="floor-title">
      <PanelHeader
        titleId="floor-title"
        eyebrow="Andar 01"
        title="Ordem do fluxo"
        hint={
          horizontal
            ? 'O trabalho percorre as etapas da esquerda para a direita. Arraste uma etapa ou use as setas para mudar a ordem. Configure os diretórios na ficha de cada agente.'
            : 'Cada etapa entrega o resultado à próxima. Arraste uma etapa ou use as setas para mudar a ordem. Configure os diretórios na ficha de cada agente.'
        }
        aside={
          <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
            {agents.length === 1 ? '1 cadeira' : `${agents.length} cadeiras`}
          </span>
        }
      />

      {agents.length > 0 ? (
        <div className="px-5 pt-3">
          {confirmClear > 0 ? (
            <div className="flex flex-col items-start gap-2">
              <p role={confirmClear === 2 ? 'alert' : undefined} className={cn('text-[13px]', confirmClear === 2 ? 'text-destructive' : 'text-muted-foreground')}>
                {confirmClear === 2
                  ? 'Esta ação excluirá todos os agentes do squad, inclusive os que estão fora do pipeline. Eles não serão apenas retirados do pipeline. O histórico das tarefas será mantido.'
                  : 'Excluir todos os agentes do squad? O histórico e a conexão serão mantidos.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="xs" variant="destructive" disabled={busy} onClick={() => {
                  if (confirmClear === 1) setConfirmClear(2)
                  else {
                    onClear()
                    setConfirmClear(0)
                  }
                }}>
                  <Trash2 />
                  {confirmClear === 2 ? 'Excluir definitivamente' : 'Confirmar exclusão'}
                </Button>
                <Button type="button" size="xs" variant="outline" onClick={() => setConfirmClear(0)}>
                  Cancelar
                </Button>
              </div>
            </div>
          ) : (
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={busy}
              title={busy ? 'Cancele ou aguarde a tarefa em execução.' : 'Excluir todos os agentes do squad'}
              onClick={() => setConfirmClear(1)}
            >
              <Trash2 />
              Excluir todos os agentes
            </Button>
          )}
        </div>
      ) : null}

      {agents.length === 0 ? (
        <div className="px-5 pb-5 pt-3">
          <div className="rounded-lg border border-dashed border-border-strong bg-secondary/50 px-4 py-8 text-center">
            <p className="text-sm font-medium text-foreground">O andar está vazio</p>
            <p className="mx-auto mt-1 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
              Adicione agentes da equipe ao pipeline para montar o fluxo.
            </p>
          </div>
        </div>
      ) : (
        <div className="px-4 pb-5 pt-3 sm:px-5">
          <ol className={cn('flex flex-col', horizontal && 'scroll-slim xl:flex-row xl:items-start xl:gap-4 xl:overflow-x-auto xl:pb-2')}>
            {agents.map((agent, index) => {
              const status = deskStatus[agent.id]
              const isDragging = draggingId === agent.id
              const isOver = overId === agent.id && draggingId !== agent.id
              return (
                <li
                  key={agent.id}
                  draggable
                  onDragStart={(event) => {
                    setDraggingId(agent.id)
                    event.dataTransfer.effectAllowed = 'move'
                    event.dataTransfer.setData('text/plain', agent.id)
                  }}
                  onDragEnd={() => {
                    setDraggingId(null)
                    setOverId(null)
                  }}
                  onDragOver={(event) => {
                    if (!draggingId || draggingId === agent.id) return
                    event.preventDefault()
                    setOverId(agent.id)
                  }}
                  onDragLeave={() => setOverId((current) => (current === agent.id ? null : current))}
                  onDrop={(event) => {
                    event.preventDefault()
                    if (draggingId && draggingId !== agent.id) onReorder(draggingId, agent.id)
                    setDraggingId(null)
                    setOverId(null)
                  }}
                  className={cn(
                    'relative min-w-0 pb-7 pl-10 last:pb-0',
                    horizontal && 'xl:w-64 xl:flex-none xl:pb-0 xl:pl-0',
                    isDragging && 'opacity-40',
                  )}
                >
                  {index < agents.length - 1 ? (
                    <>
                      <span
                        aria-hidden
                        className={cn(
                          'absolute bottom-0 left-[11px] top-8 w-px bg-border-strong',
                          horizontal && 'xl:hidden',
                        )}
                      />
                      <ArrowDown
                        aria-hidden
                        className={cn(
                          'absolute bottom-0 left-[4px] size-4 text-muted-foreground',
                          horizontal && 'xl:hidden',
                        )}
                      />
                      {horizontal ? (
                        <>
                          <span
                            aria-hidden
                            className="absolute -right-4 top-1/2 hidden h-px w-4 bg-border-strong xl:block"
                          />
                          <ArrowRight
                            aria-hidden
                            className="absolute -right-4 top-1/2 z-10 hidden size-4 -translate-y-1/2 text-muted-foreground xl:block"
                          />
                        </>
                      ) : null}
                    </>
                  ) : null}
                  <span
                    aria-hidden
                    className={cn(
                      'absolute left-0 top-3 grid size-6 place-items-center rounded-full border font-mono text-[10px] font-semibold transition-colors',
                      horizontal && 'xl:left-2 xl:top-2',
                      status === 'working'
                        ? 'border-brand bg-brand text-brand-foreground'
                        : status === 'review'
                          ? 'border-warning-foreground/40 bg-warning text-warning-foreground'
                          : status === 'passed'
                            ? 'border-success bg-success text-white'
                            : status === 'failed'
                              ? 'border-destructive bg-destructive text-white'
                              : 'border-border-strong bg-card text-muted-foreground',
                    )}
                  >
                    {stepIndex(index)}
                  </span>

                  <article
                    className={cn(
                      'flex min-h-[112px] cursor-grab flex-col rounded-xl border bg-card p-3 transition-colors active:cursor-grabbing',
                      horizontal && 'xl:min-h-[164px] xl:px-2 xl:pt-9',
                      status === 'working'
                        ? 'desk-live border-brand'
                        : status === 'review'
                          ? 'border-warning'
                          : 'border-border',
                      isOver && 'border-brand bg-brand-soft/60',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <AgentAvatar name={agent.name} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold tracking-tight text-foreground">{agent.name}</p>
                          <p className="truncate text-[13px] text-muted-foreground">{agent.role || 'sem cargo'}</p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium',
                          status === 'passed'
                            ? 'border-success/30 bg-success-soft text-success'
                            : status === 'failed'
                              ? 'border-destructive/30 bg-destructive/5 text-destructive'
                              : status === 'working'
                                ? 'border-brand/30 bg-brand-soft text-brand'
                                : status === 'review'
                                  ? 'border-warning/60 bg-warning-soft text-warning-foreground'
                                  : 'border-border bg-secondary text-muted-foreground',
                        )}
                      >
                        {status === 'passed' ? <Check aria-hidden className="size-3" /> : null}
                        {status === 'failed' ? <X aria-hidden className="size-3" /> : null}
                        {status === 'working' ? <Loader2 aria-hidden className="size-3 animate-spin" /> : null}
                        {status === 'review' ? <Eye aria-hidden className="size-3" /> : null}
                        {status === 'pending' ? <Circle aria-hidden className="size-2" /> : null}
                        {status === 'passed'
                          ? 'Passou'
                          : status === 'failed'
                            ? 'Não passou'
                            : status === 'working'
                              ? 'Em andamento'
                              : status === 'review'
                                ? 'Em revisão'
                                : 'Pendente'}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="max-w-full truncate rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                        {agent.model || 'sem modelo'}
                      </span>
                      {agent.approval ? (
                        <span className="rounded border border-warning bg-warning-soft px-1.5 py-0.5 font-mono text-[11px] text-warning-foreground">
                          aprovação
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-1.5">
                      <button
                        type="button"
                        onClick={() => onEdit(agent.id)}
                        className="rounded text-[13px] font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                        aria-label={`Abrir a ficha de ${agent.name}`}
                      >
                        Ficha
                      </button>
                      <div className="flex items-center gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onRemoveFromPipeline(agent.id)}
                          disabled={busy}
                          title={busy ? 'Aguarde a tarefa em execução.' : 'Retirar do pipeline'}
                          aria-label={`Retirar ${agent.name} do pipeline`}
                        >
                          <UserRoundMinus />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onMove(agent.id, -1)}
                          disabled={index === 0}
                          aria-label={`Mover ${agent.name} uma posição para a esquerda`}
                        >
                          <ChevronLeft />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onMove(agent.id, 1)}
                          disabled={index === agents.length - 1}
                          aria-label={`Mover ${agent.name} uma posição para a direita`}
                        >
                          <ChevronRight />
                        </Button>
                      </div>
                    </div>
                  </article>
                </li>
              )
            })}
          </ol>
        </div>
      )}
    </Panel>
  )
}
