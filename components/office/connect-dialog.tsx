'use client'

import { Check, Copy, Loader2, RefreshCw } from 'lucide-react'
import Image from 'next/image'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { VERIFICATION_URI, type DeviceStart } from '@/lib/copilot/protocol'

import { formatUserCode, relativeTime } from './format'
import { Modal } from './modal'
import { disconnect, saveConnection, updateConnectionModels } from './store'
import type { CopilotConnection } from './types'

type ConnectDialogProps = {
  open: boolean
  connection: CopilotConnection | null
  onClose: () => void
}

const STEPS = [
  'O GitHub mostra um código de uso único.',
  'Você digita o código em github.com/login/device na conta com o Copilot ativo.',
  'O app recebe a autorização e guarda a credencial só neste navegador.',
]

export function ConnectDialog({ open, connection, onClose }: ConnectDialogProps) {
  const [device, setDevice] = useState<DeviceStart | null>(null)
  const [starting, setStarting] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)

  const intervalMs = Math.max(device?.interval ?? 5, 5) * 1000

  useEffect(() => {
    if (open) return
    setDevice(null)
    setStarting(false)
    setCopied(false)
    setError(null)
    setNotice(null)
    setConfirmDisconnect(false)
  }, [open])

  useEffect(() => {
    if (!open || !device) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const poll = async () => {
      try {
        const res = await fetch('/api/copilot/device/poll', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ deviceCode: device.deviceCode }),
          cache: 'no-store',
        })
        const data = (await res.json().catch(() => null)) as {
          status?: string
          message?: string
          connection?: CopilotConnection
        } | null
        if (cancelled) return

        if (data?.status === 'ok' && data.connection) {
          saveConnection(data.connection)
          setDevice(null)
          setNotice(null)
          setError(null)
          return
        }
        if (data?.status === 'pending') {
          timer = setTimeout(poll, intervalMs)
          return
        }
        if (data?.status === 'slow_down') {
          timer = setTimeout(poll, intervalMs + 5000)
          return
        }
        setDevice(null)
        if (data?.status === 'expired') {
          setError('O código expirou antes da autorização. Gere um novo código.')
        } else if (data?.status === 'denied') {
          setError('A autorização foi cancelada no GitHub. Gere um novo código quando quiser.')
        } else {
          setError(data?.message || 'Não foi possível concluir a conexão com o Copilot.')
        }
      } catch {
        if (cancelled) return
        setDevice(null)
        setError('Sem resposta do servidor ao verificar o código. Gere um novo código.')
      }
    }

    timer = setTimeout(poll, intervalMs)
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [open, device, intervalMs])

  async function begin() {
    setStarting(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch('/api/copilot/device/start', { method: 'POST', cache: 'no-store' })
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
      if (!res.ok || typeof data?.deviceCode !== 'string' || typeof data?.userCode !== 'string') {
        throw new Error(
          typeof data?.error === 'string' ? data.error : 'Não foi possível gerar o código de conexão com o GitHub.',
        )
      }
      setDevice({
        deviceCode: data.deviceCode,
        userCode: data.userCode,
        verificationUri: typeof data.verificationUri === 'string' ? data.verificationUri : VERIFICATION_URI,
        expiresIn: Number(data.expiresIn ?? 900),
        interval: Number(data.interval ?? 5),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível gerar o código de conexão com o GitHub.')
    } finally {
      setStarting(false)
    }
  }

  async function copyCode() {
    if (!device) return
    try {
      await navigator.clipboard.writeText(device.userCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  async function refreshModels() {
    if (!connection) return
    setRefreshing(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch('/api/copilot/models', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: connection.token }),
        cache: 'no-store',
      })
      const data = (await res.json().catch(() => null)) as { models?: unknown; error?: string } | null
      if (!res.ok || !Array.isArray(data?.models)) {
        throw new Error(data?.error || 'Não foi possível atualizar a lista de modelos.')
      }
      updateConnectionModels(data.models as CopilotConnection['models'])
      setNotice('Lista de modelos atualizada.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar a lista de modelos.')
    } finally {
      setRefreshing(false)
    }
  }

  function handleDisconnect() {
    if (!confirmDisconnect) {
      setConfirmDisconnect(true)
      return
    }
    disconnect()
    setConfirmDisconnect(false)
    setNotice('Conta desconectada deste navegador.')
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Conexão"
      title={
        connection ? 'Conta conectada' : device ? 'Autorize no GitHub' : 'Conectar GitHub Copilot'
      }
      description={
        connection
          ? 'Os agentes usam esta conta para chamar os modelos do Copilot em seu nome.'
          : 'A autorização usa o fluxo oficial por código do GitHub. Sua senha nunca passa por aqui.'
      }
      footer={
        <div className="ml-auto flex items-center gap-2">
          {connection ? (
            <Button
              type="button"
              size="sm"
              variant={confirmDisconnect ? 'destructive' : 'outline'}
              onClick={handleDisconnect}
              onBlur={() => setConfirmDisconnect(false)}
            >
              {confirmDisconnect ? 'Confirmar desconexão' : 'Desconectar'}
            </Button>
          ) : null}
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>
            Fechar
          </Button>
        </div>
      }
    >
      {connection ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            {connection.avatarUrl ? (
              <Image
                src={connection.avatarUrl}
                alt=""
                width={44}
                height={44}
                className="size-11 rounded-full border border-border"
                unoptimized
              />
            ) : (
              <span
                aria-hidden
                className="grid size-11 place-items-center rounded-full border border-border bg-secondary font-mono text-[13px] uppercase text-muted-foreground"
              >
                {connection.login.slice(0, 2)}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {connection.name ? `${connection.name} · @${connection.login}` : `@${connection.login}`}
              </p>
              <p className="text-[13px] text-muted-foreground">{connection.plan}</p>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-secondary/60 px-3 py-2.5">
            <div>
              <dt className="eyebrow text-muted-foreground">Modelos</dt>
              <dd className="mt-1 font-mono text-sm text-foreground">{connection.models.length}</dd>
            </div>
            <div>
              <dt className="eyebrow text-muted-foreground">Sincronizado</dt>
              <dd className="mt-1 font-mono text-sm text-foreground">{relativeTime(connection.connectedAt)}</dd>
            </div>
          </dl>

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={refreshModels} disabled={refreshing}>
              <RefreshCw className={refreshing ? 'animate-spin' : undefined} />
              {refreshing ? 'Atualizando…' : 'Atualizar modelos'}
            </Button>
          </div>

          <p className="text-[12.5px] leading-relaxed text-muted-foreground">
            A credencial do GitHub fica guardada apenas neste navegador e é enviada ao servidor do app somente para
            chamar o Copilot. Ao desconectar, ela é apagada daqui.
          </p>
        </div>
      ) : device ? (
        <div className="flex flex-col gap-4">
          <ol className="flex flex-col gap-3">
            <li className="flex gap-3">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-border-strong font-mono text-[11px] text-muted-foreground">
                1
              </span>
              <p className="text-[13px] leading-relaxed text-foreground">
                Abra{' '}
                <a
                  href={device.verificationUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-brand underline underline-offset-4"
                >
                  github.com/login/device
                </a>{' '}
                em outra aba.
              </p>
            </li>
            <li className="flex gap-3">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-border-strong font-mono text-[11px] text-muted-foreground">
                2
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] leading-relaxed text-foreground">Digite este código na conta com o Copilot ativo:</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <code className="rounded-lg border border-border-strong bg-secondary px-3 py-2 font-mono text-xl tracking-[0.2em] text-foreground sm:text-2xl">
                    {formatUserCode(device.userCode)}
                  </code>
                  <Button type="button" variant="outline" size="sm" onClick={copyCode}>
                    {copied ? <Check /> : <Copy />}
                    {copied ? 'Copiado' : 'Copiar código'}
                  </Button>
                </div>
              </div>
            </li>
          </ol>

          <p className="flex items-center gap-2 rounded-lg border border-border bg-secondary/60 px-3 py-2.5 text-[13px] text-muted-foreground">
            <Loader2 className="size-4 shrink-0 animate-spin text-brand" aria-hidden />
            Aguardando você autorizar no GitHub. Esta janela atualiza sozinha.
          </p>
          <p className="text-[12.5px] text-muted-foreground">
            O código vale por cerca de {Math.max(1, Math.round(device.expiresIn / 60))} minutos.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <ol className="flex flex-col gap-3">
            {STEPS.map((step, index) => (
              <li key={step} className="flex gap-3">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-border-strong font-mono text-[11px] text-muted-foreground">
                  {index + 1}
                </span>
                <p className="text-[13px] leading-relaxed text-foreground">{step}</p>
              </li>
            ))}
          </ol>
          <div>
            <Button type="button" size="lg" onClick={begin} disabled={starting}>
              {starting ? <Loader2 className="animate-spin" /> : null}
              {starting ? 'Gerando código…' : error ? 'Gerar novo código' : 'Conectar GitHub Copilot'}
            </Button>
          </div>
          <p className="text-[12.5px] leading-relaxed text-muted-foreground">
            É preciso ter o GitHub Copilot ativo na conta. O plano gratuito do Copilot também funciona para uma cota
            mensal de conversas.
          </p>
        </div>
      )}

      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-[13px] leading-relaxed text-destructive"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="mt-4 text-[13px] leading-relaxed text-success">
          {notice}
        </p>
      ) : null}
    </Modal>
  )
}
