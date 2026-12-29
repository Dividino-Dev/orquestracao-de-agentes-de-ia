'use client'

import { Check, Copy, Eye, FileCode2, Loader2, Play, RotateCcw, Square, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { clockTime, stepIndex } from './format'
import { MarkdownLite } from './markdown-lite'
import { assertAgentChangeAccess, cancelRun, runTask } from './run'
import { patchStep, patchTask, resetFromStep, setTaskNote, useOffice } from './store'
import { StatusPill, stepTone } from './status-pill'
import { STEP_STATUS_LABEL, type Step, type Task } from './types'
import { applyWorkspaceChanges, parseWorkspaceProposal, visibleAgentOutput, type WorkspaceProposal } from './workspace'

type TaskDetailProps = {
  task: Task
  busy: boolean
}

export function TaskDetail({ task, busy }: TaskDetailProps) {
  const { agents } = useOffice()
  function handleRunAgain() {
    const first = task.steps[0]
    if (!first) return
    resetFromStep(task.id, first.id)
    void runTask(task.id)
  }

  function handleResume() {
    patchTask(task.id, (current) => ({
      ...current,
      status: 'queued',
      steps: current.steps.map((step) =>
        step.status === 'working' ? { ...step, status: 'pending', output: '', startedAt: null } : step,
      ),
    }))
    void runTask(task.id)
  }

  return (
    <div className="border-t border-border bg-secondary/40 px-5 pb-5 pt-4">
      <div className="rounded-lg border border-border bg-card px-3.5 py-3">
        <p className="eyebrow text-muted-foreground">Briefing</p>
        {task.pdf ? (
          <>
            <p className="mt-1.5 break-words text-[13px] leading-relaxed text-foreground/90">
              Briefing baseado no arquivo enviado: {task.pdf.name}
            </p>
            {task.pdf.description ? (
              <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-foreground/90">{task.pdf.description}</p>
            ) : null}
          </>
        ) : (
          <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-foreground/90">{task.brief}</p>
        )}
      </div>

      <ol className="mt-5">
        {task.steps.map((step, index) => (
          <StepItem
            key={step.id}
            taskId={task.id}
            step={step}
            index={index}
            isLast={index === task.steps.length - 1}
            busy={busy}
            directoryNames={Object.fromEntries((agents.find((agent) => agent.id === step.agentId)?.directoryAccess?.directories ?? []).map((directory) => [`dir-${directory.id}`, directory.name]))}
            cancelledStep={task.status === 'cancelled' && step.id === task.steps.find((item) => item.status === 'pending')?.id}
          />
        ))}
      </ol>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
        {task.status === 'done' ? (
          <Button type="button" variant="outline" size="sm" onClick={handleRunAgain} disabled={busy}>
            <RotateCcw />
            Rodar de novo
          </Button>
        ) : null}
        {task.status === 'cancelled' ? (
          <Button type="button" size="sm" onClick={handleResume} disabled={busy}>
            <Play />
            Retomar
          </Button>
        ) : null}
        <span className="ml-auto font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
          criada às {clockTime(task.createdAt)}
        </span>
      </div>
    </div>
  )
}

type StepItemProps = {
  taskId: string
  step: Step
  index: number
  isLast: boolean
  busy: boolean
  directoryNames: Record<string, string>
  cancelledStep: boolean
}

function StepItem({ taskId, step, index, isLast, busy, directoryNames, cancelledStep }: StepItemProps) {
  const noteId = useId()
  const [note, setNote] = useState('')
  const [copied, setCopied] = useState(false)
  const [applying, setApplying] = useState(false)
  const [applyError, setApplyError] = useState<string | null>(null)

  let proposal: WorkspaceProposal | null = null
  let proposalError: string | null = null
  try {
    proposal = parseWorkspaceProposal(step.output)
  } catch (error) {
    proposalError = error instanceof Error ? error.message : 'A proposta de arquivos é inválida.'
  }

  async function copyOutput() {
    try {
      await navigator.clipboard.writeText(step.output)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  async function approve() {
    setApplying(true)
    setApplyError(null)
    try {
      if (proposal) assertAgentChangeAccess(step.agentId, proposal.changes)
      if (proposal?.changes.length) {
        const changes = proposal.changes
        await applyWorkspaceChanges(changes, () => assertAgentChangeAccess(step.agentId, changes))
      }
      patchStep(taskId, step.id, { status: 'done', note: '', finishedAt: Date.now() })
      patchTask(taskId, (task) => ({ ...task, status: 'queued' }))
      void runTask(taskId)
    } catch (error) {
      setApplyError(error instanceof Error ? error.message : 'Não foi possível aplicar as alterações no diretório.')
    } finally {
      setApplying(false)
    }
  }

  function retryFromHere(keepNote: boolean) {
    setTaskNote(taskId, step.id, keepNote ? note.trim() : '')
    resetFromStep(taskId, step.id)
    void runTask(taskId)
  }

  return (
    <li className="relative pb-5 pl-9 last:pb-0">
      {!isLast ? <span aria-hidden className="absolute bottom-0 left-[11px] top-7 w-px bg-border" /> : null}
      <span
        aria-hidden
        className={cn(
          'absolute left-0 top-0 grid size-6 place-items-center rounded-full border font-mono text-[11px]',
          step.status === 'done' && 'border-success/30 bg-success-soft text-success',
          step.status === 'working' && 'border-brand bg-brand text-brand-foreground',
          step.status === 'awaiting_approval' && 'border-warning bg-warning text-warning-foreground',
          step.status === 'failed' && 'border-destructive/30 bg-destructive/10 text-destructive',
          step.status === 'pending' && 'border-border bg-card text-muted-foreground',
        )}
      >
        {step.status === 'done' ? (
          <Check className="size-3.5" />
        ) : step.status === 'working' ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : step.status === 'awaiting_approval' ? (
          <Eye className="size-3.5" />
        ) : step.status === 'failed' ? (
          <X className="size-3.5" />
        ) : (
          stepIndex(index)
        )}
      </span>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <p className="min-w-0 text-sm text-foreground">
          <span className="font-medium">{step.agentName}</span>
          <span className="text-muted-foreground"> · {step.agentRole || 'agente'}</span>
          <span className="ml-2 font-mono text-[11px] text-muted-foreground">{step.model || 'sem modelo'}</span>
        </p>
        <StatusPill tone={stepTone(step.status)}>{STEP_STATUS_LABEL[step.status]}</StatusPill>
      </div>

      {step.status === 'working' ? (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-brand">
            {step.output ? 'escrevendo a entrega…' : 'lendo o contexto…'}
          </p>
          <Button type="button" variant="outline" size="xs" onClick={() => cancelRun(taskId)}>
            <Square />
            Cancelar solicitação
          </Button>
        </div>
      ) : null}

      {step.output ? (
        <div className="mt-2">
          <StepOutput text={visibleAgentOutput(step.output)} live={step.status === 'working'} />
          {step.status !== 'working' ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <Button type="button" variant="ghost" size="xs" onClick={copyOutput}>
                {copied ? <Check /> : <Copy />}
                {copied ? 'Copiado' : 'Copiar entrega'}
              </Button>
              {step.startedAt && step.finishedAt ? (
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                  {clockTime(step.startedAt)} – {clockTime(step.finishedAt)}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {step.status === 'awaiting_approval' ? (
        <div className="mt-3 rounded-lg border border-warning bg-warning-soft p-3">
          <p className="text-[13px] font-medium text-warning-foreground">
            Revise a entrega de {step.agentName} antes de liberar o próximo passo.
          </p>
          {proposal?.summary ? (
            <p className="mt-2 text-[13px] leading-relaxed text-warning-foreground/90">{proposal.summary}</p>
          ) : null}
          {proposal?.changes.length ? (
            <div className="mt-3 flex flex-col gap-2">
              <p className="text-[12.5px] font-medium text-warning-foreground">
                {proposal.changes.length === 1
                  ? 'Arquivo proposto:'
                  : `${proposal.changes.length} arquivos propostos:`}
              </p>
              {proposal.changes.map((change) => (
                <details key={change.path} className="rounded-md border border-warning/60 bg-card">
                  <summary className="flex cursor-pointer list-none items-center gap-2 px-2.5 py-2 text-[12.5px] font-mono text-foreground">
                    <FileCode2 className="size-3.5 shrink-0 text-brand" />
                    <span className="min-w-0 break-all rounded bg-secondary px-1.5 py-0.5 text-[10px] font-sans">{directoryNames[change.space] ?? change.space}</span>
                    <span className="break-all">{change.path}</span>
                  </summary>
                  <pre className="scroll-slim max-h-80 overflow-auto border-t border-border px-2.5 py-2 font-mono text-[11px] leading-relaxed text-foreground">
                    {change.content}
                  </pre>
                </details>
              ))}
            </div>
          ) : null}
          {proposalError ? (
            <p role="alert" className="mt-2 text-[12.5px] text-destructive">
              {proposalError}
            </p>
          ) : null}
          <label htmlFor={noteId} className="mt-2 block text-[12.5px] text-warning-foreground/85">
            Ajustes para refazer (opcional)
          </label>
          <textarea
            id={noteId}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={2}
            placeholder="Ex.: detalhe os contratos de API e liste os erros de validação."
            className="mt-1 w-full resize-y rounded-md border border-warning/60 bg-card px-2.5 py-2 text-[13px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-brand focus:ring-3 focus:ring-brand/20"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={() => void approve()} disabled={busy || applying || !!proposalError}>
              {applying ? <Loader2 className="animate-spin" /> : <Check />}
              {applying
                ? 'Aplicando…'
                : proposal?.changes.length
                  ? 'Aplicar arquivos e seguir'
                  : 'Aprovar e seguir'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => retryFromHere(true)}
              disabled={busy || applying}
            >
              <RotateCcw />
              {note.trim() ? 'Refazer com ajustes' : 'Refazer entrega'}
            </Button>
          </div>
          {applyError ? (
            <p role="alert" className="mt-2 text-[12.5px] text-destructive">
              {applyError}
            </p>
          ) : null}
        </div>
      ) : null}

      {step.status === 'failed' ? (
        <div className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
          <p className="text-[13px] leading-relaxed text-destructive">
            {step.error || 'A chamada ao Copilot falhou antes de terminar.'}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => retryFromHere(false)} disabled={busy}>
              <RotateCcw />
              Tentar deste passo
            </Button>
            <span className="text-[12.5px] leading-relaxed text-muted-foreground">
              Se o erro citar o modelo, troque-o na ficha do agente.
            </span>
          </div>
        </div>
      ) : null}

      {step.status === 'done' || step.status === 'failed' || cancelledStep ? (
        <details className="mt-3" open={cancelledStep || undefined}>
          <summary className="cursor-pointer text-[13px] font-medium text-foreground">
            Refazer solicitação com informações adicionais
          </summary>
          <label htmlFor={noteId} className="mt-2 block text-[12.5px] text-muted-foreground">
            Informações ou ajustes para o agente
          </label>
          <textarea
            id={noteId}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={2}
            className="mt-1 w-full resize-y rounded-md border border-border bg-card px-2.5 py-2 text-[13px] leading-relaxed text-foreground outline-none focus:border-brand focus:ring-3 focus:ring-brand/20"
          />
          <p className="mt-1 text-[12px] text-muted-foreground">
            Os passos seguintes serão reiniciados; arquivos já aplicados não serão desfeitos.
          </p>
          <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => retryFromHere(true)} disabled={busy}>
            <RotateCcw />
            Refazer solicitação
          </Button>
        </details>
      ) : null}
    </li>
  )
}

function StepOutput({ text, live }: { text: string; live: boolean }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = ref.current
    if (element && live) element.scrollTop = element.scrollHeight
  }, [text, live])

  return (
    <div
      ref={ref}
      aria-busy={live}
      className="scroll-slim max-h-[420px] overflow-auto rounded-lg border border-border bg-card px-3.5 py-3"
    >
      <MarkdownLite text={text} />
      {live ? <span aria-hidden className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse bg-brand" /> : null}
    </div>
  )
}
