'use client'

import { useSyncExternalStore } from 'react'

import type { AgentDirectoryAccess } from './types'

const DATABASE_NAME = 'agent-office-workspace'
const STORE_NAME = 'handles'
const HANDLE_KEY_PREFIX = 'directory:'
const AGENT_HANDLE_KEY_PREFIX = 'agent-directory:'
const MAX_TREE_ENTRIES = 300
const MAX_SCANNED_DIRECTORIES = 1_000
const MAX_CONTEXT_CHARS = 18_000
const MAX_FILE_CHARS = 5_000
export const WORKSPACE_SPACES = ['Microservico', 'Frontend', 'BFF'] as const
export type WorkspaceSpace = (typeof WORKSPACE_SPACES)[number]
export const REQUIRED_WORKSPACE_SPACES = ['Microservico', 'Frontend'] as const satisfies readonly WorkspaceSpace[]

type WorkspaceHandles = Record<WorkspaceSpace, FileSystemDirectoryHandle | null>
type WorkspacePermissions = Record<WorkspaceSpace, PermissionState | 'unsupported'>

const IGNORED_DIRECTORIES = new Set([
  '.git',
  '.next',
  '.turbo',
  '.venv',
  '.aws',
  '.ssh',
  '.terraform',
  'build',
  'coverage',
  'dist',
  'node_modules',
  'out',
  'secrets',
  'target',
  'vendor',
])

const TEXT_EXTENSIONS = new Set([
  '.c',
  '.cc',
  '.cpp',
  '.cs',
  '.css',
  '.go',
  '.h',
  '.html',
  '.java',
  '.js',
  '.json',
  '.jsx',
  '.kt',
  '.md',
  '.mdx',
  '.mjs',
  '.mts',
  '.php',
  '.prisma',
  '.py',
  '.rb',
  '.rs',
  '.scss',
  '.sh',
  '.sql',
  '.swift',
  '.toml',
  '.ts',
  '.tsx',
  '.txt',
  '.vue',
  '.yaml',
  '.yml',
])

type PermissionAwareDirectoryHandle = FileSystemDirectoryHandle & {
  queryPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>
  requestPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>
}

type IterableDirectoryHandle = FileSystemDirectoryHandle & {
  values: () => AsyncIterableIterator<FileSystemDirectoryHandle | FileSystemFileHandle>
}

type DirectoryPickerWindow = Window & {
  showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>
}

type WorkspaceState = {
  loaded: boolean
  handles: WorkspaceHandles
  permissions: WorkspacePermissions
  error: string | null
}

export type WorkspaceChange = { space: string; path: string; content: string }

export type WorkspaceProposal = {
  summary: string
  changes: WorkspaceChange[]
}

export type WorkspaceSnapshot = {
  directoryNames: Record<string, string>
  context: string
  includedFiles: number
  omittedFiles: number
}

const SERVER_STATE: WorkspaceState = {
  loaded: false,
  handles: { Microservico: null, Frontend: null, BFF: null },
  permissions: { Microservico: 'unsupported', Frontend: 'unsupported', BFF: 'unsupported' },
  error: null,
}

let state = SERVER_STATE
const listeners = new Set<() => void>()
let databasePromise: Promise<IDBDatabase> | null = null

function emit() {
  listeners.forEach((listener) => listener())
}

function setState(patch: Partial<WorkspaceState>) {
  state = { ...state, ...patch }
  emit()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot() {
  return state
}

function getServerSnapshot() {
  return SERVER_STATE
}

export function useWorkspace() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise
  const pending = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Não foi possível abrir o armazenamento do diretório.'))
  })
  databasePromise = pending.catch((error) => {
    databasePromise = null
    throw error
  })
  return databasePromise
}

async function storeHandle(space: WorkspaceSpace, handle: FileSystemDirectoryHandle | null): Promise<void> {
  const database = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    const key = `${HANDLE_KEY_PREFIX}${space}`
    if (handle) store.put(handle, key)
    else store.delete(key)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('Não foi possível salvar o diretório escolhido.'))
    transaction.onabort = () => reject(transaction.error ?? new Error('O salvamento do diretório foi cancelado.'))
  })
}

async function loadHandle(space: WorkspaceSpace): Promise<FileSystemDirectoryHandle | null> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = database
      .transaction(STORE_NAME, 'readonly')
      .objectStore(STORE_NAME)
      .get(`${HANDLE_KEY_PREFIX}${space}`)
    request.onsuccess = () => resolve((request.result as FileSystemDirectoryHandle | undefined) ?? null)
    request.onerror = () => reject(request.error ?? new Error('Não foi possível recuperar o diretório salvo.'))
  })
}

export async function saveAgentDirectory(id: string, handle: FileSystemDirectoryHandle | null): Promise<void> {
  const database = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    const key = `${AGENT_HANDLE_KEY_PREFIX}${id}`
    if (handle) store.put(handle, key)
    else store.delete(key)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('Não foi possível salvar o diretório.'))
    transaction.onabort = () => reject(transaction.error ?? new Error('O salvamento do diretório foi cancelado.'))
  })
}

export async function loadAgentDirectory(id: string): Promise<FileSystemDirectoryHandle | null> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(`${AGENT_HANDLE_KEY_PREFIX}${id}`)
    request.onsuccess = () => resolve((request.result as FileSystemDirectoryHandle | undefined) ?? null)
    request.onerror = () => reject(request.error ?? new Error('Não foi possível recuperar o diretório.'))
  })
}

export async function chooseAgentDirectory(): Promise<FileSystemDirectoryHandle> {
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker
  if (!picker) throw new Error('Este navegador não permite selecionar um diretório. Use uma versão atual do Chrome ou Edge.')
  const handle = await picker({ mode: 'read' })
  const permissionHandle = handle as PermissionAwareDirectoryHandle
  if (!permissionHandle.requestPermission) throw new Error('Este navegador não permite autorizar a leitura do diretório.')
  const permission = await permissionHandle.requestPermission({ mode: 'read' })
  if (permission !== 'granted') throw new Error('O acesso de leitura ao diretório não foi concedido.')
  return handle
}

export async function requestAgentDirectoryAccess(id: string, mode: 'read' | 'readwrite' = 'read', selected?: FileSystemDirectoryHandle): Promise<void> {
  const handle = (selected ?? await loadAgentDirectory(id)) as PermissionAwareDirectoryHandle | null
  if (!handle) throw new Error('Diretório não encontrado. Remova-o e selecione-o novamente.')
  if (!handle.requestPermission) throw new Error('Este navegador não permite autorizar o diretório.')
  if (await handle.requestPermission({ mode }) !== 'granted') {
    throw new Error(`O acesso de ${mode === 'readwrite' ? 'gravação' : 'leitura'} ao diretório não foi concedido.`)
  }
}

async function permissionFor(handle: FileSystemDirectoryHandle): Promise<PermissionState> {
  const permissionHandle = handle as PermissionAwareDirectoryHandle
  if (!permissionHandle.queryPermission) return 'prompt'
  return permissionHandle.queryPermission({ mode: 'readwrite' })
}

export async function initializeWorkspace(): Promise<void> {
  try {
    const handles = { ...SERVER_STATE.handles }
    const permissions = { ...SERVER_STATE.permissions }
    const errors: string[] = []
    for (const space of WORKSPACE_SPACES) {
      const handle = await loadHandle(space)
      handles[space] = handle
      if (!handle) continue
      try {
        permissions[space] = await permissionFor(handle)
      } catch (reason) {
        permissions[space] = 'prompt'
        errors.push(
          reason instanceof Error ? reason.message : `Não foi possível verificar o acesso a ${space}.`,
        )
      }
    }
    setState({ loaded: true, handles, permissions, error: errors.length ? errors.join(' ') : null })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Não foi possível carregar o diretório salvo.'
    setState({ loaded: true, error: message })
  }
}

export async function chooseWorkspaceDirectory(space: WorkspaceSpace): Promise<void> {
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker
  if (!picker) {
    throw new Error('Este navegador não permite selecionar um diretório. Use uma versão atual do Chrome ou Edge.')
  }

  const handle = await picker({ mode: 'readwrite' })
  const permissionHandle = handle as PermissionAwareDirectoryHandle
  if (!permissionHandle.requestPermission) {
    throw new Error('Este navegador não permite conceder acesso de gravação ao diretório.')
  }
  const permission = await permissionHandle.requestPermission({ mode: 'readwrite' })
  if (permission !== 'granted') {
    throw new Error('O acesso de leitura e gravação ao diretório não foi concedido.')
  }

  for (const otherSpace of WORKSPACE_SPACES) {
    const otherHandle = state.handles[otherSpace]
    if (otherSpace !== space && otherHandle && (await handle.isSameEntry(otherHandle))) {
      throw new Error(`Esse diretório já está selecionado para ${otherSpace}. Escolha um diretório diferente.`)
    }
  }

  await storeHandle(space, handle)
  setState({
    loaded: true,
    handles: { ...state.handles, [space]: handle },
    permissions: { ...state.permissions, [space]: permission },
    error: null,
  })
}

export async function requestWorkspaceAccess(space: WorkspaceSpace): Promise<void> {
  const handle = state.handles[space] as PermissionAwareDirectoryHandle | null
  if (!handle) throw new Error(`Escolha um diretório para ${space} primeiro.`)
  if (!handle.requestPermission) {
    throw new Error('Este navegador não permite solicitar novamente o acesso ao diretório.')
  }
  const permission = await handle.requestPermission({ mode: 'readwrite' })
  if (permission !== 'granted') {
    setState({ permissions: { ...state.permissions, [space]: permission } })
    throw new Error(`O acesso ao diretório de ${space} foi negado. Conceda a permissão para continuar.`)
  }
  setState({ permissions: { ...state.permissions, [space]: permission }, error: null })
}

export async function clearWorkspaceDirectory(space: WorkspaceSpace): Promise<void> {
  await storeHandle(space, null)
  setState({
    handles: { ...state.handles, [space]: null },
    permissions: { ...state.permissions, [space]: 'unsupported' },
    error: null,
  })
}

function isTextFile(path: string): boolean {
  const name = path.split('/').pop()?.toLowerCase() ?? ''
  if (name === '.gitignore' || name === '.editorconfig' || name === 'dockerfile' || name === 'makefile') {
    return true
  }
  if (name.startsWith('.env')) return false
  if (/(^|[._-])(secret|credential|private[-_]?key)([._-]|$)/i.test(name)) return false
  if (/^(id_rsa|id_ed25519)(\.|$)/i.test(name) || /\.(lock|min\.js|map|pem|key|p12|pfx)$/i.test(name)) return false
  const extension = name.includes('.') ? `.${name.split('.').pop()}` : ''
  return TEXT_EXTENSIONS.has(extension)
}

async function collectTextFiles(directory: FileSystemDirectoryHandle): Promise<{
  files: Array<{ path: string; handle: FileSystemFileHandle }>
  truncated: boolean
}> {
  const files: Array<{ path: string; handle: FileSystemFileHandle }> = []
  const pending = [{ handle: directory, path: '' }]
  let truncated = false

  for (let index = 0; index < pending.length; index += 1) {
    const current = pending[index]
    for await (const entry of (current.handle as IterableDirectoryHandle).values()) {
      const path = current.path ? `${current.path}/${entry.name}` : entry.name
      if (entry.kind === 'directory') {
        if (IGNORED_DIRECTORIES.has(entry.name.toLowerCase())) continue
        if (pending.length >= MAX_SCANNED_DIRECTORIES) truncated = true
        else pending.push({ handle: entry as FileSystemDirectoryHandle, path })
      } else if (isTextFile(path)) {
        if (files.length >= MAX_TREE_ENTRIES) return { files, truncated: true }
        files.push({ path, handle: entry as FileSystemFileHandle })
      }
    }
  }
  return { files, truncated }
}

function filePriority(path: string): number {
  if (/^(readme|package\.json|pyproject\.toml|go\.mod|cargo\.toml|pom\.xml)/i.test(path)) return 0
  if (/^(app|src|lib|components|pages)\//i.test(path)) return 1
  return 2
}

export async function readWorkspaceSnapshot(access?: AgentDirectoryAccess): Promise<WorkspaceSnapshot> {
  const directoryNames: Record<string, string> = {}
  const files: Array<{ source: string; path: string; handle: FileSystemFileHandle }> = []
  const truncatedSources: string[] = []
  const sources: Array<{ key: string; name: string; description: string; write: boolean; handle: FileSystemDirectoryHandle }> = []
  for (const directory of access?.enabled ? access.directories : []) {
    const handle = await loadAgentDirectory(directory.id) as PermissionAwareDirectoryHandle | null
    if (!handle) throw new Error(`O diretório ${directory.name} não está disponível. Selecione-o novamente na ficha do agente.`)
    if (!handle.queryPermission || await handle.queryPermission({ mode: 'read' }) !== 'granted') {
      throw new Error(`Reautorize a leitura do diretório ${directory.name} na ficha do agente.`)
    }
    const key = `dir-${directory.id}`
    directoryNames[key] = handle.name
    sources.push({ key, name: handle.name, description: directory.description, write: directory.write === true, handle })
  }
  for (const source of sources) {
    const collected = await collectTextFiles(source.handle)
    files.push(...collected.files.map((file) => ({ ...file, source: source.key })))
    if (collected.truncated) truncatedSources.push(source.key)
  }

  files.sort(
    (a, b) =>
      filePriority(a.path) - filePriority(b.path) ||
      sources.findIndex((source) => source.key === a.source) - sources.findIndex((source) => source.key === b.source) ||
      a.path.split('/').length - b.path.split('/').length ||
      a.path.localeCompare(b.path),
  )
  const treeLimit = 6_000
  const tree: string[] = []
  let treeChars = 0
  for (const file of files) {
    const path = `${file.source}/${file.path}`
    if (treeChars + path.length + 1 > treeLimit) break
    tree.push(path)
    treeChars += path.length + 1
  }
  const treeOmitted = files.length - tree.length
  if (treeOmitted > 0) tree.push(`[… ${treeOmitted} caminhos omitidos …]`)

  const directoriesContext = sources.map((source) =>
    `- ${source.key}: ${source.name} (${source.write ? 'gravação permitida após aprovação' : 'somente leitura'})${source.description ? ` — ${source.description}` : ''}`,
  ).join('\n') || 'Nenhum diretório autorizado.'
  let context = `Diretórios:\n${directoriesContext}\nArquivos de texto encontrados (${files.length}):\n${tree.join('\n')}`
  if (truncatedSources.length > 0) {
    context += `\nVarredura parcial em ${truncatedSources.join(', ')}: limite de arquivos ou diretórios atingido; outros caminhos podem não aparecer.`
  }
  let includedFiles = 0
  let remaining = MAX_CONTEXT_CHARS - context.length

  for (let sourceIndex = 0; sourceIndex < sources.length; sourceIndex += 1) {
    const source = sources[sourceIndex]
    const spaceBudget = Math.floor(remaining / (sources.length - sourceIndex))
    const spaceStart = remaining
    for (const file of files.filter((item) => item.source === source.key)) {
      const spaceRemaining = spaceBudget - (spaceStart - remaining)
      if (spaceRemaining <= 200) break
      const source = await file.handle.getFile()
      if (source.size > 200_000) continue
      const content = await source.text()
      if (content.includes('\u0000')) continue
      const path = `${file.source}/${file.path}`
      const excerpt =
        content.length > MAX_FILE_CHARS ? `${content.slice(0, MAX_FILE_CHARS)}\n[… arquivo truncado …]` : content
      const section = `\n\n--- ARQUIVO ${path} ---\n${excerpt}\n--- FIM DO ARQUIVO ---`
      if (section.length > spaceRemaining) {
        const available = Math.max(0, spaceRemaining - `\n\n--- ARQUIVO ${path} ---\n--- FIM DO ARQUIVO ---`.length)
        if (available > 200) {
          const section = `\n\n--- ARQUIVO ${path} ---\n${excerpt.slice(0, available)}\n[… contexto truncado …]\n--- FIM DO ARQUIVO ---`
          context += section
          remaining -= section.length
          includedFiles += 1
        }
        break
      }
      context += section
      remaining -= section.length
      includedFiles += 1
    }
  }

  context += `\n\nConteúdo enviado: ${includedFiles} de ${files.length} arquivos. Arquivos sem conteúdo podem aparecer apenas na árvore; caminhos excedentes podem ter sido omitidos.`

  return {
    directoryNames,
    context,
    includedFiles,
    omittedFiles: Math.max(0, files.length - includedFiles),
  }
}

function isWorkspaceSpace(value: unknown): value is WorkspaceSpace {
  return typeof value === 'string' && WORKSPACE_SPACES.some((space) => space === value)
}

function isDirectorySpace(value: unknown): value is string {
  return typeof value === 'string' && /^dir-[a-zA-Z0-9_-]{1,128}$/.test(value)
}

function isSafeWorkspacePath(path: string): boolean {
  if (!path || path.length > 240 || path.startsWith('/') || path.includes('\\') || path.includes(':')) return false
  const segments = path.split('/')
  return segments.every(
    (segment) =>
      segment.length > 0 &&
      segment !== '.' &&
      segment !== '..' &&
      !segment.endsWith('.') &&
      !segment.endsWith(' ') &&
      !IGNORED_DIRECTORIES.has(segment.toLowerCase()) &&
      !segment.toLowerCase().startsWith('.env'),
  ) && isTextFile(path)
}

export function parseWorkspaceProposal(output: string): WorkspaceProposal | null {
  const match = output.match(/<workspace-changes>\s*([\s\S]*?)\s*<\/workspace-changes>/i)
  if (!match) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(match[1])
  } catch {
    throw new Error('O agente produziu alterações em formato inválido; nenhum arquivo foi gravado.')
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('O agente produziu uma proposta de alteração inválida.')
  }
  const value = parsed as { summary?: unknown; changes?: unknown }
  if (!Array.isArray(value.changes) || value.changes.length > 20) {
    throw new Error('A proposta deve conter no máximo 20 arquivos.')
  }

  let totalChars = 0
  const seen = new Set<string>()
  const changes = value.changes.map((item) => {
    if (!item || typeof item !== 'object') throw new Error('A proposta contém um arquivo inválido.')
    const change = item as { space?: unknown; path?: unknown; content?: unknown }
    if (
      !(isWorkspaceSpace(change.space) || isDirectorySpace(change.space)) ||
      typeof change.path !== 'string' ||
      !isSafeWorkspacePath(change.path) ||
      typeof change.content !== 'string' ||
      change.content.length > 100_000
    ) {
      throw new Error('A proposta contém uma área, caminho ou conteúdo inválido.')
    }
    const normalizedPath = `${change.space}:${change.path}`.toLowerCase()
    if (seen.has(normalizedPath)) throw new Error(`O arquivo "${change.path}" aparece mais de uma vez na proposta.`)
    seen.add(normalizedPath)
    totalChars += change.content.length
    if (totalChars > 300_000) throw new Error('A proposta excede o limite total de conteúdo.')
    return { space: change.space, path: change.path, content: change.content }
  })

  return {
    summary: typeof value.summary === 'string' ? value.summary.slice(0, 2_000) : '',
    changes,
  }
}

export function visibleAgentOutput(output: string): string {
  return output.replace(/<workspace-changes>[\s\S]*?<\/workspace-changes>/gi, '').trim()
}

export async function applyWorkspaceChanges(changes: WorkspaceChange[], assertAccess: () => void): Promise<void> {
  const roots = new Map<string, FileSystemDirectoryHandle>()
  for (const change of changes) {
    if (!isDirectorySpace(change.space) || !isSafeWorkspacePath(change.path)) {
      throw new Error(`A área ou o caminho "${change.path}" não é permitido.`)
    }
    assertAccess()
    const root = await loadAgentDirectory(change.space.slice(4))
    if (!root) throw new Error('O diretório da proposta não está mais disponível.')
    const permission = await permissionFor(root)
    if (permission !== 'granted') {
      throw new Error('O acesso de gravação ao diretório expirou. Reautorize o acesso na ficha do agente e tente novamente.')
    }
    assertAccess()
    roots.set(change.space, root)
  }

  for (const change of changes) {
    assertAccess()
    const root = roots.get(change.space)
    if (!root) throw new Error(`O diretório de ${change.space} não está disponível.`)
    const segments = change.path.split('/')
    const fileName = segments.pop()
    if (!fileName) throw new Error(`O caminho "${change.path}" não identifica um arquivo.`)

    let directory = root
    for (const segment of segments) {
      assertAccess()
      directory = await directory.getDirectoryHandle(segment, { create: true })
    }
    assertAccess()
    const file = await directory.getFileHandle(fileName, { create: true })
    assertAccess()
    const writable = await file.createWritable()
    try {
      assertAccess()
      await writable.write(change.content)
      assertAccess()
      await writable.close()
    } catch (error) {
      await writable.abort().catch(() => {})
      throw error
    }
  }
}
