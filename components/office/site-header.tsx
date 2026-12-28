'use client'

import { cn } from '@/lib/utils'

import type { CopilotConnection } from './types'

type SiteHeaderProps = {
  connection: CopilotConnection | null
  onOpenConnection: () => void
}

export function SiteHeader({ connection, onOpenConnection }: SiteHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-border-strong pb-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-lg border border-foreground bg-card font-mono text-[11px] tracking-[0.06em] text-foreground"
        >
          E/A
        </span>
        <div className="min-w-0">
          <p className="eyebrow text-muted-foreground">Andar 01 · desenvolvimento de software</p>
          <h1 className="mt-1 text-xl font-semibold leading-tight tracking-tight text-foreground sm:text-2xl">
            Escritório de Agentes
          </h1>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenConnection}
        className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <span
          aria-hidden
          className={cn('size-2 rounded-full', connection ? 'bg-success' : 'bg-warning')}
        />
        {connection ? `Copilot · @${connection.login}` : 'Conectar Copilot'}
      </button>
    </header>
  )
}
