import { useSyncExternalStore } from 'react'

import type { CopilotConnection, CopilotQuota, ModelInfo } from '@/lib/copilot/protocol'

import { WORKSPACE_SPACES, type WorkspaceSpace } from './workspace'
import type { Agent, OfficeState, Step, Task } from './types'

const STORAGE_KEY = 'escritorio-agentes:v2'
const CONNECTION_KEY = 'escritorio-agentes:connection'
const EMPTY: OfficeState = { version: 2, connection: null, agents: [], tasks: [] }

let state: OfficeState | null = null
const listeners = new Set<() => void>()
let persistTimer: ReturnType<typeof setTimeout> | null = null
let databaseTimer: ReturnType<typeof setTimeout> | null = null
let databaseReady = false
let databaseWrite: Promise<void> = Promise.resolve()
let initialization: Promise<void> | null = null
let persistenceError: string | null = null

function isBrowser() {
  return typeof window !== 'undefined'
}

function currentSquadId() {
  return new URLSearchParams(window.location.search).get('squad') || 'main'
}

function storageKey() {
  const squadId = currentSquadId()
  return squadId === 'main' ? STORAGE_KEY : `${STORAGE_KEY}:${squadId}`
}

function officeUrl() {
  return `/api/office?squadId=${encodeURIComponent(currentSquadId())}`
}

function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function sanitize(raw: unknown): OfficeState {
  if (!raw || typeof raw !== 'object') return EMPTY
  const data = raw as Partial<OfficeState>
  if (data.version !== 2 || !Array.isArray(data.agents) || !Array.isArray(data.tasks)) return EMPTY

  const connection =
    data.connection && typeof data.connection.token === 'string' && typeof data.connection.login === 'string'
      ? data.connection
      : null

  const agents: Agent[] = data.agents
    .filter((a): a is Agent => Boolean(a) && typeof a.id === 'string' && typeof a.name === 'string')
    .map((a) => {
      const role = typeof a.role === 'string' ? a.role : ''
      const savedSpaces = (a as Agent & { workspaceSpaces?: unknown }).workspaceSpaces
      const inferredSpaces: WorkspaceSpace[] = /backend/i.test(role)
        ? ['Microservico', 'BFF']
        : /frontend/i.test(role)
          ? ['Frontend']
          : []
      const workspaceSpaces = Array.isArray(savedSpaces)
        ? savedSpaces.filter((space): space is WorkspaceSpace =>
            WORKSPACE_SPACES.some((validSpace) => validSpace === space),
          )
        : inferredSpaces
      const savedAccess = a.directoryAccess
      const directoryAccess = savedAccess && typeof savedAccess.enabled === 'boolean'
        ? {
            enabled: savedAccess.enabled,
            legacyAreasDismissed: savedAccess.legacyAreasDismissed === true,
            spaces: Array.isArray(savedAccess.spaces)
              ? savedAccess.spaces.filter((item) => item && WORKSPACE_SPACES.includes(item.space)).map((item) => ({
                  space: item.space,
                  description: typeof item.description === 'string' ? item.description.slice(0, 500) : '',
                }))
              : [],
            directories: Array.isArray(savedAccess.directories)
              ? savedAccess.directories.filter((item) => item && typeof item.id === 'string' && typeof item.name === 'string').map((item) => ({
                  id: item.id,
                  name: item.name,
                  description: typeof item.description === 'string' ? item.description.slice(0, 500) : '',
                  write: item.write === true,
                }))
              : [],
          }
        : undefined

      return {
        id: a.id,
        name: a.name,
        role,
        instructions: typeof a.instructions === 'string' ? a.instructions : '',
        model: typeof a.model === 'string' ? a.model : '',
        approval: a.approval === true,
        inPipeline: a.inPipeline !== false,
        workspaceSpaces,
        directoryAccess,
        createdAt: typeof a.createdAt === 'number' ? a.createdAt : Date.now(),
      }
    })

  // Uma execução interrompida pelo fechamento da aba não pode ficar "trabalhando" para sempre.
  const tasks: Task[] = data.tasks
    .filter((t): t is Task => Boolean(t) && typeof t.id === 'string' && Array.isArray(t.steps))
    .map((t) => {
      const interrupted = t.status === 'running'
      return {
        ...t,
        status: interrupted ? 'cancelled' : t.status,
        steps: t.steps.map((s) =>
          s.status === 'working' ? { ...s, status: 'pending' as const, output: '', startedAt: null } : s,
        ),
      }
    })

  return { version: 2, connection, agents, tasks }
}

function load(): OfficeState {
  try {
    const raw = window.localStorage.getItem(storageKey())
    const local = raw ? sanitize(JSON.parse(raw)) : EMPTY
    const shared = window.localStorage.getItem(CONNECTION_KEY)
    const legacy = window.localStorage.getItem(STORAGE_KEY)
    const connection = shared !== null ? JSON.parse(shared) : legacy ? sanitize(JSON.parse(legacy)).connection : null
    return sanitize({ ...local, connection })
  } catch {
    return EMPTY
  }
}

function persistLocal() {
  if (!isBrowser() || !state) return
  try {
    window.localStorage.setItem(storageKey(), JSON.stringify(state))
    window.localStorage.setItem(CONNECTION_KEY, JSON.stringify(state.connection))
  } catch {
    // armazenamento cheio ou bloqueado: o estado continua em memória
  }
}

async function writeDatabase(snapshot: OfficeState) {
  const response = await fetch(officeUrl(), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ agents: snapshot.agents, tasks: snapshot.tasks }),
  })
  if (!response.ok) throw new Error('Database write failed')
}

function setPersistenceError(error: string | null) {
  if (persistenceError === error) return
  persistenceError = error
  emit()
}

function scheduleDatabasePersist() {
  if (!databaseReady || databaseTimer) return
  databaseTimer = setTimeout(() => {
    databaseTimer = null
    const snapshot = getOfficeSnapshot()
    databaseWrite = databaseWrite
      .catch(() => {})
      .then(() => writeDatabase(snapshot))
      .then(() => setPersistenceError(null))
      .catch(() => setPersistenceError('O banco SQLite não respondeu. As alterações estão apenas na cópia local.'))
  }, 500)
}

function persistNow() {
  persistLocal()
  scheduleDatabasePersist()
}

function schedulePersist() {
  if (!isBrowser() || persistTimer) return
  persistTimer = setTimeout(() => {
    persistTimer = null
    persistLocal()
    scheduleDatabasePersist()
  }, 150)
}

function emit() {
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getOfficeSnapshot(): OfficeState {
  if (!isBrowser()) return EMPTY
  if (!state) state = load()
  return state
}

function mutate(recipe: (current: OfficeState) => OfficeState) {
  state = recipe(getOfficeSnapshot())
  schedulePersist()
  emit()
}

export function useOffice(): OfficeState {
  return useSyncExternalStore(subscribe, getOfficeSnapshot, () => EMPTY)
}

export function getOfficePersistenceError(): string | null {
  return persistenceError
}

export function useOfficePersistenceError(): string | null {
  return useSyncExternalStore(subscribe, getOfficePersistenceError, () => null)
}

export function initializeOffice(): Promise<void> {
  if (!isBrowser()) return Promise.resolve()
  if (initialization) return initialization

  const localState = getOfficeSnapshot()
  initialization = (async () => {
    const response = await fetch(officeUrl(), { cache: 'no-store' })
    if (!response.ok) throw new Error('Database read failed')
    const result = (await response.json()) as {
      initialized?: unknown
      state?: { agents?: unknown; tasks?: unknown }
    }
    if (typeof result.initialized !== 'boolean') throw new Error('Invalid database response')

    if (result.initialized) {
      if (!result.state || !Array.isArray(result.state.agents) || !Array.isArray(result.state.tasks)) {
        throw new Error('Invalid database state')
      }
      state = sanitize({
        version: 2,
        connection: localState.connection,
        agents: result.state.agents,
        tasks: result.state.tasks,
      })
    } else {
      await writeDatabase(localState)
    }

    databaseReady = true
    setPersistenceError(null)
    persistLocal()
    emit()
  })().catch((error: unknown) => {
    setPersistenceError('Não foi possível conectar ao banco SQLite. A cópia local foi mantida.')
    initialization = null
    throw error
  })

  return initialization
}

export async function flushOffice() {
  if (persistTimer) clearTimeout(persistTimer)
  if (databaseTimer) clearTimeout(databaseTimer)
  persistTimer = null
  databaseTimer = null
  persistLocal()
  if (!databaseReady) throw new Error('O escritório ainda não está conectado ao banco.')
  const snapshot = getOfficeSnapshot()
  databaseWrite = databaseWrite.catch(() => {}).then(() => writeDatabase(snapshot))
  await databaseWrite
}

export function forgetDeletedSquad(squadId: string) {
  if (!isBrowser()) return
  if (currentSquadId() === squadId) {
    if (persistTimer) clearTimeout(persistTimer)
    if (databaseTimer) clearTimeout(databaseTimer)
    persistTimer = null
    databaseTimer = null
    databaseReady = false
    initialization = null
    state = null
    setPersistenceError(null)
  }
  try {
    window.localStorage.removeItem(squadId === 'main' ? STORAGE_KEY : `${STORAGE_KEY}:${squadId}`)
  } catch {
  }
}

if (isBrowser()) {
  window.addEventListener('pagehide', persistNow)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persistNow()
  })
}

/* ---------------------------------- agentes --------------------------------- */

export function addAgent(input: Omit<Agent, 'id' | 'createdAt'>): string {
  const id = uid()
  mutate((current) => ({
    ...current,
    agents: [...current.agents, { ...input, id, createdAt: Date.now() }],
  }))
  return id
}

export function updateAgent(id: string, patch: Partial<Omit<Agent, 'id'>>) {
  mutate((current) => ({
    ...current,
    agents: current.agents.map((agent) => (agent.id === id ? { ...agent, ...patch } : agent)),
  }))
}

export function removeAgent(id: string) {
  mutate((current) => ({ ...current, agents: current.agents.filter((agent) => agent.id !== id) }))
}

export function clearAgents() {
  mutate((current) => ({ ...current, agents: [] }))
}

export function setAgentPipeline(id: string, inPipeline: boolean) {
  mutate((current) => ({
    ...current,
    agents: current.agents.map((agent) => agent.id === id ? { ...agent, inPipeline } : agent),
  }))
}

export function moveAgent(id: string, offset: -1 | 1) {
  mutate((current) => {
    const active = current.agents.filter((agent) => agent.inPipeline !== false)
    const from = active.findIndex((agent) => agent.id === id)
    const target = active[from + offset]
    if (from < 0 || !target) return current
    const agents = [...current.agents]
    const sourceIndex = agents.findIndex((agent) => agent.id === id)
    const targetIndex = agents.findIndex((agent) => agent.id === target.id)
    ;[agents[sourceIndex], agents[targetIndex]] = [agents[targetIndex], agents[sourceIndex]]
    return { ...current, agents }
  })
}

export function moveAgentTo(id: string, targetId: string) {
  mutate((current) => {
    const from = current.agents.findIndex((agent) => agent.id === id)
    const target = current.agents.findIndex((agent) => agent.id === targetId)
    if (from < 0 || target < 0 || from === target) return current
    const agents = [...current.agents]
    const [item] = agents.splice(from, 1)
    const insertAt = from < target ? target - 1 : target
    agents.splice(insertAt, 0, item)
    return { ...current, agents }
  })
}

/* --------------------------------- conexão ---------------------------------- */

export function saveConnection(connection: CopilotConnection) {
  mutate((current) => {
    // mantém o modelo escolhido pelos agentes se ele continuar disponível na conta
    const available = new Set(connection.models.map((model) => model.id))
    const fallback = connection.models[0]?.id ?? ''
    return {
      ...current,
      connection,
      agents: current.agents.map((agent) =>
        agent.model && available.has(agent.model) ? agent : { ...agent, model: fallback },
      ),
    }
  })
}

export function updateConnectionModels(models: ModelInfo[]) {
  mutate((current) => {
    if (!current.connection) return current
    const available = new Set(models.map((model) => model.id))
    const fallback = models[0]?.id ?? ''
    return {
      ...current,
      connection: { ...current.connection, models },
      agents: current.agents.map((agent) =>
        agent.model && available.has(agent.model) ? agent : { ...agent, model: fallback },
      ),
    }
  })
}

export function updateCopilotQuota(quota: CopilotQuota | null) {
  mutate((current) => {
    if (!current.connection) return current
    return { ...current, connection: { ...current.connection, quota } }
  })
}

export function disconnect() {
  mutate((current) => ({ ...current, connection: null }))
}

/* --------------------------------- tarefas ---------------------------------- */

export function createTask(input: { title: string; brief: string; pdf?: Task['pdf'] }): string | null {
  const current = getOfficeSnapshot()
  const pipelineAgents = current.agents.filter((agent) => agent.inPipeline !== false)
  if (pipelineAgents.length === 0) return null
  const title = input.title.trim().slice(0, 160)
  const brief = input.brief.trim().slice(0, 20_000)
  if (!title || !brief) return null

  const id = uid()
  const now = Date.now()
  const steps: Step[] = pipelineAgents.map((agent) => ({
    id: uid(),
    agentId: agent.id,
    agentName: agent.name,
    agentRole: agent.role,
    instructions: agent.instructions,
    model: agent.model,
    approval: agent.approval,
    status: 'pending',
    output: '',
    error: null,
    note: '',
    startedAt: null,
    finishedAt: null,
  }))

  const task: Task = { id, title, brief, pdf: input.pdf, status: 'queued', steps, createdAt: now, updatedAt: now }
  mutate((prev) => ({ ...prev, tasks: [task, ...prev.tasks].slice(0, 40) }))
  return id
}

export function patchTask(taskId: string, recipe: (task: Task) => Task) {
  mutate((current) => ({
    ...current,
    tasks: current.tasks.map((task) =>
      task.id === taskId ? { ...recipe(task), updatedAt: Date.now() } : task,
    ),
  }))
}

export function patchStep(taskId: string, stepId: string, patch: Partial<Step>) {
  patchTask(taskId, (task) => ({
    ...task,
    steps: task.steps.map((step) => (step.id === stepId ? { ...step, ...patch } : step)),
  }))
}

export function appendOutput(taskId: string, stepId: string, text: string) {
  patchTask(taskId, (task) => ({
    ...task,
    steps: task.steps.map((step) => (step.id === stepId ? { ...step, output: step.output + text } : step)),
  }))
}

export function setTaskNote(taskId: string, stepId: string, note: string) {
  patchStep(taskId, stepId, { note })
}

export function resetFromStep(taskId: string, stepId: string) {
  const agentModels = new Map(getOfficeSnapshot().agents.map((agent) => [agent.id, agent.model]))
  patchTask(taskId, (task) => {
    const from = task.steps.findIndex((step) => step.id === stepId)
    if (from < 0) return task
    return {
      ...task,
      status: 'queued',
      steps: task.steps.map((step, index) =>
        index >= from
          ? {
              ...step,
              model: agentModels.get(step.agentId) ?? step.model,
              status: 'pending',
              output: '',
              error: null,
              startedAt: null,
              finishedAt: null,
            }
          : step,
      ),
    }
  })
}

export function removeTask(taskId: string) {
  mutate((current) => ({ ...current, tasks: current.tasks.filter((task) => task.id !== taskId) }))
}
