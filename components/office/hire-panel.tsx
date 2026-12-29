'use client'

import { AgentAvatar } from './agent-avatar'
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
    <Panel aria-labelledby="hire-title" className="h-full">
      <PanelHeader
        titleId="hire-title"
        eyebrow="Contratar"
        title="Quem trabalha aqui"
        hint="Selecione uma pessoa para adicionar ao fluxo. Configure as instruções, o modelo e a revisão na ficha."
      />

      {!connection ? (
        <div className="mx-5 mt-3 rounded-lg border border-warning bg-warning-soft px-3 py-2.5 text-[13px] leading-relaxed text-warning-foreground">
          Os agentes só trabalham com o Copilot conectado.{' '}
          <button type="button" onClick={onOpenConnection} className="font-semibold underline underline-offset-4">
            Conectar agora
          </button>
        </div>
      ) : null}

      <ul aria-label="Agentes disponíveis" className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(112px,1fr))] gap-2 border-t border-border px-4 py-4">
        {AGENT_PRESETS.map((preset) => (
          <li key={preset.key}>
            <button
              type="button"
              onClick={() => onHire(preset)}
              aria-describedby={`agent-description-${preset.key}`}
              title={firstLine(preset.instructions)}
              className="group flex h-full w-full min-w-0 flex-col items-center gap-2 rounded-lg border border-border bg-card px-2 py-3 text-center transition-colors hover:border-brand hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/40"
            >
              <span className="transition-transform group-hover:scale-105">
                <AgentAvatar name={preset.name} showAdd />
              </span>
              <span className="min-w-0 w-full">
                <span className="block truncate text-[13px] font-semibold text-foreground">{preset.name}</span>
                <span className="mt-0.5 block min-h-8 text-[11px] leading-snug text-muted-foreground">
                  {preset.role}
                </span>
              </span>
              <span id={`agent-description-${preset.key}`} className="sr-only">{firstLine(preset.instructions)}</span>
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
