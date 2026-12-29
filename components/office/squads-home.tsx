'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, Check, Layers3, Pencil, Plus, Trash2, UsersRound, X } from 'lucide-react'

import { Button } from '@/components/ui/button'

import { Modal } from './modal'
import { forgetDeletedSquad, initializeOffice } from './store'

type Squad = { id: string; name: string; taskCount: number; pipelineAgentCount: number }

export function SquadsHome() {
  const [squads, setSquads] = useState<Squad[]>([])
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Squad | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      try {
        async function fetchSquads() {
          const response = await fetch('/api/squads', { cache: 'no-store' })
          if (!response.ok) throw new Error('Não foi possível carregar os squads.')
          return (await response.json() as { squads: Squad[] }).squads
        }
        let loadedSquads = await fetchSquads()
        if (loadedSquads.some((squad) => squad.id === 'main')) {
          await initializeOffice()
          loadedSquads = await fetchSquads()
        }
        if (active) setSquads(loadedSquads)
      } catch {
        if (active) setError('Não foi possível carregar os squads. Verifique a conexão com o banco e recarregue a página.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [])

  async function createSquad(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim() || creating) return
    setCreating(true)
    setError('')
    try {
      const response = await fetch('/api/squads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      const data = await response.json() as { squad?: Squad; error?: string }
      if (!response.ok || !data.squad) throw new Error(data.error || 'Não foi possível criar o squad.')
      setSquads((current) => [...current, data.squad!])
      setName('')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível criar o squad.')
    } finally {
      setCreating(false)
    }
  }

  async function renameSquad(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault()
    if (!editingName.trim() || saving) return
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/squads', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, name: editingName }),
      })
      const data = await response.json() as { squad?: { id: string; name: string }; error?: string }
      if (!response.ok || !data.squad) throw new Error(data.error || 'Não foi possível alterar o nome do squad.')
      const updatedName = data.squad.name
      setSquads((current) => current.map((squad) => squad.id === id ? { ...squad, name: updatedName } : squad))
      setEditingId(null)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível alterar o nome do squad.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteSquad() {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    setDeleteError('')
    try {
      const response = await fetch('/api/squads', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: deleteTarget.id }),
      })
      const data = await response.json() as { error?: string }
      if (!response.ok) throw new Error(data.error || 'Não foi possível excluir o squad.')
      forgetDeletedSquad(deleteTarget.id)
      setSquads((current) => current.filter((squad) => squad.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch (failure) {
      setDeleteError(failure instanceof Error ? failure.message : 'Não foi possível excluir o squad.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-275 flex-col px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex items-center gap-3 border-b border-border-strong pb-4">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-lg border border-foreground bg-card font-mono text-[11px]">E/A</span>
        <div>
          <p className="eyebrow text-muted-foreground">Escritório de agentes</p>
          <h1 className="mt-1 text-xl font-semibold leading-tight sm:text-2xl">Squads</h1>
        </div>
      </header>

      <main className="flex-1 py-8">
        <div className="flex flex-wrap items-end justify-between gap-5 border-b border-border-strong pb-5">
          <div>
            <p className="eyebrow text-muted-foreground">Área de trabalho</p>
            <h2 className="mt-2 text-lg font-semibold">Seus squads</h2>
            <p className="mt-1 text-sm text-muted-foreground">{loading ? 'Carregando...' : `${squads.length} ${squads.length === 1 ? 'squad' : 'squads'}`}</p>
          </div>
          <form onSubmit={createSquad} className="flex w-full gap-2 sm:w-auto">
            <label htmlFor="squad-name" className="sr-only">Nome do novo squad</label>
            <input id="squad-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required placeholder="Nome do squad" className="h-10 min-w-0 flex-1 rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40 sm:w-56" />
            <button type="submit" disabled={creating || loading || !name.trim()} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50">
              <Plus aria-hidden className="size-4" /> {creating ? 'Criando...' : 'Criar squad'}
            </button>
          </form>
        </div>

        {error ? <p role="alert" className="mt-4 rounded-md border border-destructive/30 bg-card px-4 py-3 text-sm text-destructive">{error}</p> : null}
        {!loading && squads.length === 0 && !error ? <p className="py-10 text-sm text-muted-foreground">Nenhum squad cadastrado.</p> : null}
        <div className="grid gap-3 pt-5 sm:grid-cols-2 lg:grid-cols-3">
          {squads.map((squad, index) => (
            <article key={squad.id} className="flex min-h-40 min-w-0 flex-col rounded-md border border-border-strong bg-card p-5 transition-colors hover:border-brand">
              <div className="flex items-start justify-between gap-4">
                <span className="grid size-9 place-items-center rounded-md bg-brand-soft text-brand"><UsersRound aria-hidden className="size-4" /></span>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[11px] text-muted-foreground">{String(index + 1).padStart(2, '0')}</span>
                  {editingId !== squad.id ? <button type="button" title="Alterar nome" aria-label={`Alterar nome de ${squad.name}`} disabled={saving} onClick={() => { setEditingId(squad.id); setEditingName(squad.name); setError('') }} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-50"><Pencil aria-hidden className="size-4" /></button> : null}
                  {editingId !== squad.id ? <button type="button" title="Excluir squad" aria-label={`Excluir ${squad.name}`} disabled={saving} onClick={() => { setDeleteTarget(squad); setDeleteError('') }} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-destructive focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-50"><Trash2 aria-hidden className="size-4" /></button> : null}
                </div>
              </div>
              {editingId === squad.id ? (
                <form onSubmit={(event) => renameSquad(event, squad.id)} className="mt-4 flex min-w-0 items-center gap-1">
                  <label htmlFor={`rename-${squad.id}`} className="sr-only">Nome do squad</label>
                  <input id={`rename-${squad.id}`} value={editingName} onChange={(event) => setEditingName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape' && !saving) setEditingId(null) }} maxLength={100} required autoFocus disabled={saving} className="h-9 min-w-0 flex-1 rounded-md border border-input bg-card px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40" />
                  <button type="submit" title="Salvar nome" aria-label="Salvar nome" disabled={saving || !editingName.trim()} className="grid size-9 shrink-0 place-items-center rounded-md text-success hover:bg-success-soft disabled:opacity-50"><Check aria-hidden className="size-4" /></button>
                  <button type="button" title="Cancelar edição" aria-label="Cancelar edição" disabled={saving} onClick={() => setEditingId(null)} className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary disabled:opacity-50"><X aria-hidden className="size-4" /></button>
                </form>
              ) : (
                <a href={`/?squad=${encodeURIComponent(squad.id)}`} className="group mt-4 flex min-w-0 flex-1 flex-col rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
                  <h3 className="wrap-break-word text-base font-semibold">{squad.name}</h3>
                  <div className="mt-auto flex items-end justify-between gap-2 pt-3 text-sm text-muted-foreground">
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      <span className="inline-flex items-center gap-1.5"><Layers3 aria-hidden className="size-4" /> {squad.taskCount} {squad.taskCount === 1 ? 'tarefa' : 'tarefas'}</span>
                      <span className="inline-flex items-center gap-1.5"><UsersRound aria-hidden className="size-4" /> {squad.pipelineAgentCount} {squad.pipelineAgentCount === 1 ? 'agente' : 'agentes'} no pipeline</span>
                    </div>
                    <ArrowRight aria-label="Abrir squad" className="size-4 text-foreground transition-transform group-hover:translate-x-1" />
                  </div>
                </a>
              )}
            </article>
          ))}
        </div>
      </main>
      <footer className="border-t border-border-strong pt-3 font-mono text-[11px] uppercase text-muted-foreground">Escritório de Agentes</footer>
      <Modal
        open={deleteTarget !== null}
        onClose={() => { if (!deleting) setDeleteTarget(null) }}
        eyebrow="Excluir squad"
        title="Confirmar exclusão"
        description="Esta ação não pode ser desfeita."
        footer={
          <div className="ml-auto flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting} autoFocus>Cancelar</Button>
            <Button type="button" variant="destructive" onClick={deleteSquad} disabled={deleting}>
              <Trash2 aria-hidden /> {deleting ? 'Excluindo...' : 'Excluir squad'}
            </Button>
          </div>
        }
      >
        <p className="wrap-break-word text-sm">Excluir <strong>{deleteTarget?.name}</strong> apagará todos os agentes, tarefas e todo o histórico deste squad.</p>
        {deleteError ? <p role="alert" className="mt-3 text-sm text-destructive">{deleteError}</p> : null}
      </Modal>
    </div>
  )
}