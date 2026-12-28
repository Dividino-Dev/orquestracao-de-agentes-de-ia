'use client'

import { FolderOpen, FolderSync, Loader2, X } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'

import {
  chooseWorkspaceDirectory,
  clearWorkspaceDirectory,
  requestWorkspaceAccess,
  useWorkspace,
  type WorkspaceSpace,
} from './workspace'

export function WorkspaceDirectorySelector({ space }: { space: WorkspaceSpace }) {
  const workspace = useWorkspace()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const handle = workspace.handles[space]
  const permissionGranted = workspace.permissions[space] === 'granted'

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') return
      setError(reason instanceof Error ? reason.message : `Não foi possível acessar o diretório de ${space}.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-md border border-border/80 bg-secondary/40 px-2 py-2">
      <div className="flex min-w-0 items-center gap-1.5">
        <FolderOpen aria-hidden className="size-3.5 shrink-0 text-brand" />
        <span className="shrink-0 text-[11px] font-semibold text-foreground">
          {space}
          {space === 'BFF' ? ' (opcional)' : ''}
        </span>
        <span
          className="min-w-0 flex-1 break-all text-[11px] text-muted-foreground"
          title={handle ? `Diretório selecionado: ${handle.name}` : undefined}
        >
          {handle
            ? `Diretório selecionado: ${handle.name}`
            : space === 'BFF'
              ? 'Diretório selecionado: nenhum (BFF não utilizado)'
              : 'Diretório selecionado: nenhum'}
        </span>
        {handle ? (
          <span className="shrink-0 font-mono text-[9px] uppercase text-muted-foreground">
            {permissionGranted ? 'ok' : 'autorizar'}
          </span>
        ) : null}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        <Button
          type="button"
          variant={handle ? 'outline' : 'default'}
          size="xs"
          onClick={() => void run(() => chooseWorkspaceDirectory(space))}
          disabled={busy || !workspace.loaded}
        >
          {busy ? <Loader2 className="animate-spin" /> : <FolderOpen />}
          {handle ? 'Trocar' : 'Escolher diretório'}
        </Button>
        {handle && !permissionGranted ? (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => void run(() => requestWorkspaceAccess(space))}
            disabled={busy}
          >
            <FolderSync />
            Reautorizar
          </Button>
        ) : null}
        {handle ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => void run(() => clearWorkspaceDirectory(space))}
            disabled={busy}
            aria-label={space === 'BFF' ? 'Não usar BFF e desconectar diretório' : `Desconectar diretório de ${space}`}
          >
            <X />
            {space === 'BFF' ? 'Não usar BFF' : 'Desconectar'}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="mt-1.5 text-[11px] leading-snug text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
