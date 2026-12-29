'use client'

import { FileUp, Loader2, Play, X } from 'lucide-react'
import { useId, useState, type ChangeEvent, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import type { Task } from './types'

type TaskComposerProps = {
  agentsCount: number
  connected: boolean
  busy: boolean
  onCreate: (title: string, brief: string, pdf?: Task['pdf']) => boolean
  onOpenConnection: () => void
}

const inputClass =
  'w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-brand focus:ring-3 focus:ring-brand/20 disabled:bg-secondary disabled:text-muted-foreground'

class PdfImportError extends Error {}

export function TaskComposer({
  agentsCount,
  connected,
  busy,
  onCreate,
  onOpenConnection,
}: TaskComposerProps) {
  const ids = { title: useId(), brief: useId(), pdf: useId() }
  const [title, setTitle] = useState('')
  const [brief, setBrief] = useState('')
  const [readingPdf, setReadingPdf] = useState(false)
  const [pdf, setPdf] = useState<{ name: string; text: string } | null>(null)
  const [pdfError, setPdfError] = useState<string | null>(null)
  const taskBrief = [pdf?.text, brief.trim()].filter(Boolean).join('\n\n')
  const briefTooLong = taskBrief.length > 20_000

  let blocked: string | null = null
  if (!connected) blocked = 'Conecte o GitHub Copilot para os agentes poderem trabalhar.'
  else if (agentsCount === 0) blocked = 'Adicione ao menos um agente ao pipeline para montar a fila.'
  else if (busy) blocked = 'Uma tarefa já está em execução. Espere terminar ou cancele antes de começar outra.'

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (blocked || readingPdf || briefTooLong) return
    if (!title.trim() || !taskBrief) return
    const created = onCreate(title.trim(), taskBrief, pdf ? { name: pdf.name, description: brief.trim() } : undefined)
    if (created) {
      setTitle('')
      setBrief('')
      setPdf(null)
      setPdfError(null)
    }
  }

  async function handlePdf(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setPdfError(null)
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setPdfError('Selecione um arquivo PDF.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setPdfError('O PDF deve ter no máximo 10 MB.')
      return
    }

    setReadingPdf(true)
    try {
      const pdfjs = await import('pdfjs-dist')
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
      const loading = pdfjs.getDocument({ data: await file.arrayBuffer() })
      let text: string
      try {
        const document = await loading.promise
        if (document.numPages > 100) throw new PdfImportError('O PDF deve ter no máximo 100 páginas.')
        const pages: string[] = []
        for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
          const page = await document.getPage(pageNumber)
          const content = await page.getTextContent()
          pages.push(content.items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '')).join('').trim())
          page.cleanup()
        }
        text = pages.filter(Boolean).join('\n\n').trim()
      } finally {
        await loading.destroy()
      }
      if (!text) throw new PdfImportError('O PDF não contém texto selecionável. Documentos digitalizados precisam de OCR.')
      if (text.length > 20_000) throw new PdfImportError('O texto do PDF ultrapassa o limite de 20.000 caracteres.')
      setPdf({ name: file.name, text })
      setTitle((current) => current.trim() ? current : file.name.replace(/\.pdf$/i, '').slice(0, 160) || 'Tarefa importada')
    } catch (error) {
      setPdfError(error instanceof PdfImportError
        ? error.message
        : 'Não foi possível ler o PDF. Verifique se o arquivo está íntegro e não possui senha.')
    } finally {
      setReadingPdf(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mx-5 mt-3 flex flex-col gap-3 rounded-lg border border-border bg-secondary/50 p-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.title} className="text-[13px] font-medium text-foreground">
          Título da tarefa
        </label>
        <input
          id={ids.title}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          disabled={!!blocked}
          required
          maxLength={160}
          autoComplete="off"
          placeholder="Ex.: Sistema de reservas de salas de reunião"
          className={inputClass}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={ids.brief} className="text-[13px] font-medium text-foreground">
            Briefing{pdf ? ' (opcional)' : ''}
          </label>
          <label
            htmlFor={ids.pdf}
            className={cn('inline-flex items-center gap-1.5 rounded-md border border-input bg-card px-2.5 py-1.5 text-[12px] font-medium text-foreground focus-within:ring-3 focus-within:ring-ring/40',
              blocked || readingPdf ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-secondary')}
          >
            {readingPdf ? <Loader2 className="size-3.5 animate-spin" /> : <FileUp className="size-3.5" />}
            {readingPdf ? 'Lendo PDF…' : 'Importar PDF'}
            <input id={ids.pdf} type="file" accept=".pdf,application/pdf" onChange={handlePdf} disabled={!!blocked || readingPdf} className="sr-only" />
          </label>
        </div>
        <textarea
          id={ids.brief}
          value={brief}
          onChange={(event) => setBrief(event.target.value)}
          disabled={!!blocked || readingPdf}
          required={!pdf}
          rows={4}
          maxLength={20000}
          placeholder="O que precisa ser construído, para quem, com quais restrições e o que já existe."
          className={cn(inputClass, 'resize-y leading-relaxed')}
        />
        {pdf ? (
          <div className="flex flex-wrap items-center gap-2">
            <p role="status" className="min-w-0 break-all text-[12px] text-muted-foreground">PDF: {pdf.name}</p>
            <Button type="button" size="xs" variant="ghost" onClick={() => setPdf(null)} disabled={readingPdf} aria-label="Remover PDF">
              <X />
            </Button>
          </div>
        ) : null}
        {pdfError ? <p role="alert" className="text-[12px] text-destructive">{pdfError}</p> : null}
        {briefTooLong ? <p role="alert" className="text-[12px] text-destructive">O PDF e o briefing ultrapassam o limite de 20.000 caracteres.</p> : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={cn('max-w-prose text-[12.5px] leading-relaxed text-muted-foreground', blocked && 'text-warning-foreground')}>
          {blocked ?? `Os ${agentsCount === 1 ? 'passo' : `${agentsCount} passos`} rodam em sequência, na ordem do andar.`}
          {!connected && blocked ? (
            <>
              {' '}
              <button
                type="button"
                onClick={onOpenConnection}
                className="font-semibold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 rounded"
              >
                Conectar
              </button>
            </>
          ) : null}
        </p>
        <Button type="submit" size="lg" disabled={!!blocked || readingPdf || briefTooLong}>
          <Play />
          Iniciar tarefa
        </Button>
      </div>
    </form>
  )
}
