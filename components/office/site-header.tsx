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
  const quotaPercentages = (['chat', 'completions', 'premium_interactions'] as const).flatMap((category) => {
    const value = quotaFields?.quota_snapshots?.[category]?.percent_remaining
    return typeof value === 'number' && Number.isFinite(value) ? [{ category, value }] : []
  })
  const displayQuotaPercentages = quotaPercentages.length > 0
    ? quotaPercentages
    : percentRemaining !== null
      ? [{ category: 'chat' as const, value: percentRemaining }]
      : []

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
            <details
              className="group relative"
              onMouseEnter={(event) => {
                event.currentTarget.open = true
              }}
              onMouseLeave={(event) => {
                event.currentTarget.open = false
              }}
            >
              <summary className="cursor-pointer list-none rounded-full border border-border bg-card px-3 py-1.5 font-mono text-[12px] font-medium text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
                COTAS
              </summary>
              <div className="absolute right-0 z-20 w-64 rounded-lg border border-border bg-card p-3 text-foreground shadow-lg">
                {displayQuotaPercentages.length > 0 ? (
                  <dl className="space-y-2 font-mono text-[12px]">
                    {displayQuotaPercentages.map(({ category, value }) => (
                      <div key={category} className="flex items-center justify-between gap-4">
                        <dt className="text-muted-foreground">{category}</dt>
                        <dd className="font-medium">{value}%</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="text-[12px] text-muted-foreground">
                    {quotaError || 'Percentuais de cota indisponíveis.'}
                  </p>
                )}
                {quota?.resetAt ? (
                  <p className="mt-3 border-t border-border pt-2 text-[11px] text-muted-foreground">
                    Renova em {quota.resetAt}
                  </p>
                ) : null}
              </div>
            </details>
          </>
        ) : null}
      </div>
    </header>
  )
}
