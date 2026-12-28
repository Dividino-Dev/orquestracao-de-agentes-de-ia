'use client'

import { FolderOpen, FolderSync, Loader2, X } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'

import { Panel, PanelHeader } from './panel'
import {
  chooseWorkspaceDirectory,
  clearWorkspaceDirectory,
  requestWorkspaceAccess,
  useWorkspace,
} from './workspace'

export function RepositoryPanel() {
  const workspace = useWorkspace()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') return
      setError(reason instanceof Error ? reason.message : 'Não foi possível acessar o diretório.')
    } finally {
      setBusy(false)
    }
  }

  const permissionGranted = workspace.permission === 'granted'

  return (
    <Panel>
      <PanelHeader
        eyebrow="Espaço de trabalho"
        title="Diretório do projeto"
        hint="Os agentes leem os arquivos de texto selecionados e só gravam mudanças depois da sua aprovação."
      />
      <div className="flex flex-col gap-3 px-5 pb-4 pt-3">
        <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-secondary/60 px-3 py-2.5">
          <FolderOpen aria-hidden className="size-4 shrink-0 text-brand" />
          <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
            {workspace.handle?.name ?? 'Nenhum diretório selecionado'}
          </span>
          {workspace.handle ? (
            <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
              {permissionGranted ? 'conectado' : 'autorizar'}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={workspace.handle ? 'outline' : 'default'}
            size="sm"
            onClick={() => void run(chooseWorkspaceDirectory)}
            disabled={busy || !workspace.loaded}
          >
            {busy ? <Loader2 className="animate-spin" /> : <FolderOpen />}
            {workspace.handle ? 'Trocar diretório' : 'Escolher diretório'}
          </Button>
          {workspace.handle && !permissionGranted ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void run(requestWorkspaceAccess)}
              disabled={busy}
            >
              <FolderSync />
              Reautorizar acesso
            </Button>
          ) : null}
          {workspace.handle ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void run(clearWorkspaceDirectory)}
              disabled={busy}
              aria-label="Desconectar diretório"
            >
              <X />
              Desconectar
            </Button>
          ) : null}
        </div>

        <p className="text-[11.5px] leading-relaxed text-muted-foreground">
          Os arquivos enviados como contexto vão para o serviço do GitHub Copilot. Pastas como .git e node_modules,
          arquivos de ambiente e arquivos binários são ignorados.
        </p>
        {workspace.error || error ? (
          <p role="alert" className="text-[12.5px] leading-relaxed text-destructive">
            {error ?? workspace.error}
          </p>
        ) : null}
      </div>
    </Panel>
  )
}
