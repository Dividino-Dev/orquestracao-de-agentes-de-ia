'use client'

import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'

type ModalProps = {
  open: boolean
  onClose: () => void
  eyebrow: string
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
}

// Usa o <dialog> nativo: prende o foco, fecha no Esc e devolve o foco ao abrir/fechar.
export function Modal({ open, onClose, eyebrow, title, description, children, footer }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose()
      }}
      className="m-auto w-[calc(100vw-1.5rem)] max-w-lg rounded-xl border border-border bg-card p-0 text-foreground shadow-[0_24px_60px_-20px_rgba(16,22,29,0.45)] backdrop:bg-[rgba(16,22,29,0.45)] open:block"
    >
      <div className="flex max-h-[min(86dvh,760px)] flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <p className="eyebrow text-muted-foreground">{eyebrow}</p>
            <h2 id={titleId} className="mt-1 text-base font-semibold tracking-tight text-foreground">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Fechar">
            <X />
          </Button>
        </header>
        <div className="scroll-slim flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? (
          <footer className="flex flex-wrap items-center gap-2 border-t border-border bg-secondary/60 px-5 py-3">
            {footer}
          </footer>
        ) : null}
      </div>
    </dialog>
  )
}
