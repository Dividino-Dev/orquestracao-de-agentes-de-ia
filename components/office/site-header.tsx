'use client'

import { useEffect, useState } from 'react'

import { cn } from '@/lib/utils'

import type { CopilotQuotaFields } from '@/lib/copilot/protocol'

import { updateCopilotQuota } from './store'
import type { CopilotConnection } from './types'

type SiteHeaderProps = {
  connection: CopilotConnection | null
  onOpenConnection: () => void
}

export function SiteHeader({ connection, onOpenConnection }: SiteHeaderProps) {
  const [quotaError, setQuotaError] = useState<string | null>(null)
  const [quotaFields, setQuotaFields] = useState<CopilotQuotaFields | null>(null)
  const quota = connection?.quota ?? null
  const percentRemaining = quota?.percentRemaining ?? null

  useEffect(() => {
    if (!connection) {
      setQuotaError(null)
      return
    }

    let active = true
    const refreshQuota = async () => {
      try {
        const response = await fetch('/api/copilot/quota', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token: connection.token }),
          cache: 'no-store',
        })
        const data = (await response.json().catch(() => null)) as
          | { quota?: CopilotConnection['quota']; fields?: CopilotQuotaFields; error?: string }
          | null
        if (!response.ok) throw new Error(data?.error || 'Não foi possível consultar a cota do Copilot.')
        if (!active) return
        updateCopilotQuota(data?.quota ?? null)
        setQuotaFields(data?.fields ?? null)
        setQuotaError(null)
      } catch (error) {
        if (!active) return
        updateCopilotQuota(null)
        setQuotaFields(null)
        setQuotaError(error instanceof Error ? error.message : 'Não foi possível consultar a cota do Copilot.')
      }
    }

    void refreshQuota()
    const timer = window.setInterval(() => void refreshQuota(), 5 * 60 * 1000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [connection?.token])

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

      <div className="flex flex-wrap items-center gap-2">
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
        {connection ? (
          <>
            <span
              role="status"
              title={
                quota && percentRemaining !== null
                  ? `quota_snapshots.chat.percent_remaining: ${percentRemaining}${
                      quota.resetAt ? `. Renova em ${quota.resetAt}` : ''
                    }`
                  : quotaError || 'A API do Copilot não informou quota_snapshots.chat.percent_remaining.'
              }
              aria-label={
                percentRemaining !== null
                  ? `${percentRemaining}% de cota restante`
                  : 'Percentual de cota restante indisponível'
              }
              className={cn(
                'rounded-full border px-3 py-1.5 font-mono text-[12px] font-medium',
                percentRemaining !== null && percentRemaining <= 10
                  ? 'border-destructive/30 bg-destructive/5 text-destructive'
                  : percentRemaining !== null && percentRemaining <= 25
                    ? 'border-warning/60 bg-warning-soft text-warning-foreground'
                    : 'border-border bg-card text-muted-foreground',
              )}
            >
              {percentRemaining !== null ? `Cota restante ·  ${percentRemaining}%` : 'Cota indisponível'}
            </span>
            <details className="relative">
              <summary className="cursor-pointer rounded-full border border-border bg-card px-3 py-1.5 text-[12px] text-foreground hover:bg-secondary">
                Ver campos da API
              </summary>
              <pre className="absolute right-0 z-20 mt-2 max-h-80 w-[min(90vw,32rem)] overflow-auto rounded-lg border border-border bg-card p-3 font-mono text-[11px] leading-relaxed text-foreground shadow-lg">
                {quotaFields
                  ? JSON.stringify(quotaFields, null, 2)
                  : quotaError || 'Aguardando resposta da API de cotas…'}
              </pre>
            </details>
          </>
        ) : null}
      </div>
    </header>
  )
}
