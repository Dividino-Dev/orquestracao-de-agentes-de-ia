'use client'

import { Plus } from 'lucide-react'

import { AGENT_PRESETS, CUSTOM_PRESET, type AgentPreset } from './presets'
import { Panel, PanelHeader } from './panel'
import type { CopilotConnection } from './types'

type HirePanelProps = {
  connection: CopilotConnection | null
  onHire: (preset: AgentPreset) => void
  onOpenConnection: () => void
}

export function HirePanel({ connection, onHire, onOpenConnection }: HirePanelProps) {
  return (
    <Panel aria-labelledby="hire-title">
      <PanelHeader
        titleId="hire-title"
        eyebrow="Contratar"
        title="Quem trabalha aqui"
        hint="Escolha um cargo pronto ou escreva o seu. Cada agente tem uma ficha com instruções, modelo e se pede revisão."
      />

      {!connection ? (
        <div className="mx-5 mt-3 rounded-lg border border-warning bg-warning-soft px-3 py-2.5 text-[13px] leading-relaxed text-warning-foreground">
          Os agentes só trabalham com o Copilot conectado.{' '}
          <button type="button" onClick={onOpenConnection} className="font-semibold underline underline-offset-4">
            Conectar agora
          </button>
        </div>
      ) : null}

      <ul className="mt-3 flex flex-col divide-y divide-border border-t border-border">
        {AGENT_PRESETS.map((preset) => (
          <li key={preset.key}>
            <button
              type="button"
              onClick={() => onHire(preset)}
              className="group flex w-full items-start gap-3 px-5 py-3 text-left transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/40"
            >
              <span
                aria-hidden
                className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md border border-border bg-card text-muted-foreground transition-colors group-hover:border-brand group-hover:text-brand"
              >
                <Plus className="size-3.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground">
                  {preset.role}
                  <span className="ml-2 font-mono text-[11px] font-normal uppercase tracking-[0.08em] text-muted-foreground">
                    {preset.name}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-[12.5px] text-muted-foreground">
                  {firstLine(preset.instructions)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className="border-t border-border px-5 py-3">
        <button
          type="button"
          onClick={() => onHire(CUSTOM_PRESET)}
          className="text-[13px] font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 rounded"
        >
          Contratar agente sob medida
        </button>
      </div>
    </Panel>
  )
}

function firstLine(text: string): string {
  return text.split('\n')[0] ?? ''
}
