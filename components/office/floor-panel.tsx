'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { stepIndex } from './format'
import { Panel, PanelHeader } from './panel'
import type { Agent } from './types'

export type DeskStatus = 'working' | 'review'

type FloorPanelProps = {
  agents: Agent[]
  deskStatus: Record<string, DeskStatus>
  onMove: (id: string, offset: -1 | 1) => void
  onReorder: (id: string, targetId: string) => void
  onEdit: (id: string) => void
}

export function FloorPanel({ agents, deskStatus, onMove, onReorder, onEdit }: FloorPanelProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)

  return (
    <Panel aria-labelledby="floor-title">
      <PanelHeader
        titleId="floor-title"
        eyebrow="Andar 01"
        title="Ordem do fluxo"
        hint="O trabalho anda da esquerda para a direita. Arraste uma cadeira ou use as setas para mudar a ordem."
        aside={
          <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
            {agents.length === 1 ? '1 cadeira' : `${agents.length} cadeiras`}
          </span>
        }
      />

      {agents.length === 0 ? (
        <div className="px-5 pb-5 pt-3">
          <div className="rounded-lg border border-dashed border-border-strong bg-secondary/50 px-4 py-8 text-center">
            <p className="text-sm font-medium text-foreground">O andar está vazio</p>
            <p className="mx-auto mt-1 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
              Contrate um agente no painel ao lado. Ele aparece aqui como uma cadeira, e a ordem das cadeiras é a ordem
              em que o trabalho passa de um para o outro.
            </p>
          </div>
        </div>
      ) : (
        <div className="relative px-4 pb-4 pt-1 sm:px-5">
          <div aria-hidden className="pointer-events-none absolute inset-x-4 top-[16px] h-px bg-border-strong sm:inset-x-5" />
          <ol className="scroll-slim relative flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 pt-7">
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
                    'relative w-[228px] shrink-0 snap-start sm:w-[240px]',
                    isDragging && 'opacity-40',
                  )}
                >
                  <span
                    aria-hidden
                    className="pointer-events-none absolute -top-[21px] left-3 flex h-3 items-center gap-2 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground"
                  >
                    <span
                      className={cn(
                        'size-2 rounded-full border transition-colors',
                        status === 'working'
                          ? 'border-brand bg-brand'
                          : status === 'review'
                            ? 'border-warning-foreground/40 bg-warning'
                            : 'border-border-strong bg-card',
                      )}
                    />
                    {stepIndex(index)}
                  </span>

                  <article
                    className={cn(
                      'flex h-full cursor-grab flex-col rounded-lg border bg-card p-3 transition-colors active:cursor-grabbing',
                      status === 'working'
                        ? 'desk-live border-brand'
                        : status === 'review'
                          ? 'border-warning'
                          : 'border-border',
                      isOver && 'border-brand bg-brand-soft/60',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold tracking-tight text-foreground">{agent.name}</p>
                        <p className="truncate text-[13px] text-muted-foreground">{agent.role || 'sem cargo'}</p>
                      </div>
                      {status === 'working' ? (
                        <span className="eyebrow shrink-0 pt-0.5 text-brand">trabalhando</span>
                      ) : null}
                      {status === 'review' ? (
                        <span className="eyebrow shrink-0 pt-0.5 text-warning-foreground">revisão</span>
                      ) : null}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="max-w-full truncate rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                        {agent.model || 'sem modelo'}
                      </span>
                      {agent.approval ? (
                        <span className="rounded border border-warning bg-warning-soft px-1.5 py-0.5 font-mono text-[11px] text-warning-foreground">
                          aprovação
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2">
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
