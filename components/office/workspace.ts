'use client'

import { useSyncExternalStore } from 'react'

const DATABASE_NAME = 'agent-office-workspace'
const STORE_NAME = 'handles'
const HANDLE_KEY = 'selected-directory'
const MAX_TREE_ENTRIES = 300
const MAX_DIRECTORY_DEPTH = 12
const MAX_CONTEXT_CHARS = 18_000
const MAX_FILE_CHARS = 5_000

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
  queryPermission?: (descriptor: { mode: 'readwrite' }) => Promise<PermissionState>
  requestPermission?: (descriptor: { mode: 'readwrite' }) => Promise<PermissionState>
}

type IterableDirectoryHandle = FileSystemDirectoryHandle & {
  values: () => AsyncIterableIterator<FileSystemDirectoryHandle | FileSystemFileHandle>
}

type DirectoryPickerWindow = Window & {
  showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>
}

type WorkspaceState = {
  loaded: boolean
  handle: FileSystemDirectoryHandle | null
  permission: PermissionState | 'unsupported'
  error: string | null
}

export type WorkspaceChange = {
  path: string
  content: string
}

export type WorkspaceProposal = {
  summary: string
  changes: WorkspaceChange[]
}

export type WorkspaceSnapshot = {
  directoryName: string
  context: string
  includedFiles: number
  omittedFiles: number
}

const SERVER_STATE: WorkspaceState = {
  loaded: false,
  handle: null,
  permission: 'unsupported',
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

async function storeHandle(handle: FileSystemDirectoryHandle | null): Promise<void> {
  const database = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    if (handle) store.put(handle, HANDLE_KEY)
    else store.delete(HANDLE_KEY)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('Não foi possível salvar o diretório escolhido.'))
    transaction.onabort = () => reject(transaction.error ?? new Error('O salvamento do diretório foi cancelado.'))
  })
}

async function loadHandle(): Promise<FileSystemDirectoryHandle | null> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(HANDLE_KEY)
    request.onsuccess = () => resolve((request.result as FileSystemDirectoryHandle | undefined) ?? null)
    request.onerror = () => reject(request.error ?? new Error('Não foi possível recuperar o diretório salvo.'))
  })
}

async function permissionFor(handle: FileSystemDirectoryHandle): Promise<PermissionState> {
  const permissionHandle = handle as PermissionAwareDirectoryHandle
  if (!permissionHandle.queryPermission) return 'prompt'
  return permissionHandle.queryPermission({ mode: 'readwrite' })
}

export async function initializeWorkspace(): Promise<void> {
  try {
    const handle = await loadHandle()
    let permission: PermissionState | 'unsupported' = 'unsupported'
    let error: string | null = null
    if (handle) {
      try {
        permission = await permissionFor(handle)
      } catch (reason) {
        permission = 'prompt'
        error = reason instanceof Error ? reason.message : 'Não foi possível verificar o acesso ao diretório.'
      }
    }
    setState({ loaded: true, handle, permission, error })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Não foi possível carregar o diretório salvo.'
    setState({ loaded: true, error: message })
  }
}

export async function chooseWorkspaceDirectory(): Promise<void> {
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

  await storeHandle(handle)
  setState({ loaded: true, handle, permission, error: null })
}

export async function requestWorkspaceAccess(): Promise<void> {
  const handle = state.handle as PermissionAwareDirectoryHandle | null
  if (!handle) throw new Error('Escolha um diretório de trabalho primeiro.')
  if (!handle.requestPermission) {
    throw new Error('Este navegador não permite solicitar novamente o acesso ao diretório.')
  }
  const permission = await handle.requestPermission({ mode: 'readwrite' })
  if (permission !== 'granted') {
    setState({ permission })
    throw new Error('O acesso ao diretório foi negado. Conceda a permissão para continuar.')
  }
  setState({ permission, error: null })
}

export async function clearWorkspaceDirectory(): Promise<void> {
  await storeHandle(null)
  setState({ handle: null, permission: 'unsupported', error: null })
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

async function collectTextFiles(
  directory: FileSystemDirectoryHandle,
  prefix = '',
  result: Array<{ path: string; handle: FileSystemFileHandle }> = [],
  depth = 0,
): Promise<Array<{ path: string; handle: FileSystemFileHandle }>> {
  for await (const entry of (directory as IterableDirectoryHandle).values()) {
    if (result.length >= MAX_TREE_ENTRIES) break
    const path = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.kind === 'directory') {
      if (depth < MAX_DIRECTORY_DEPTH && !IGNORED_DIRECTORIES.has(entry.name.toLowerCase())) {
        await collectTextFiles(entry as FileSystemDirectoryHandle, path, result, depth + 1)
      }
    } else if (isTextFile(path)) {
      result.push({ path, handle: entry as FileSystemFileHandle })
    }
  }
  return result
}

function filePriority(path: string): number {
  if (/^(readme|package\.json|pyproject\.toml|go\.mod|cargo\.toml|pom\.xml)/i.test(path)) return 0
  if (/^(app|src|lib|components|pages)\//i.test(path)) return 1
  return 2
}

export async function readWorkspaceSnapshot(): Promise<WorkspaceSnapshot> {
  const handle = state.handle
  if (!handle) throw new Error('Selecione um diretório antes de iniciar uma tarefa.')
  const permission = await permissionFor(handle)
  if (permission !== 'granted') {
    setState({ permission })
    throw new Error('O acesso ao diretório precisa ser autorizado novamente. Use “Reautorizar acesso”.')
  }

  const files = await collectTextFiles(handle)
  files.sort((a, b) => filePriority(a.path) - filePriority(b.path) || a.path.localeCompare(b.path))
  const treeLimit = 6_000
  const tree: string[] = []
  let treeChars = 0
  for (const file of files) {
    if (treeChars + file.path.length + 1 > treeLimit) break
    tree.push(file.path)
    treeChars += file.path.length + 1
  }
  const treeOmitted = files.length - tree.length
  if (treeOmitted > 0) tree.push(`[… ${treeOmitted} caminhos omitidos …]`)
  let context = `Diretório selecionado: ${handle.name}\nArquivos de texto encontrados (${files.length}):\n${tree.join('\n')}`
  let includedFiles = 0
  let remaining = MAX_CONTEXT_CHARS - context.length

  for (const file of files) {
    if (remaining <= 200) break
    const source = await file.handle.getFile()
    if (source.size > 200_000) continue
    const content = await source.text()
    if (content.includes('\u0000')) continue
    const excerpt = content.length > MAX_FILE_CHARS ? `${content.slice(0, MAX_FILE_CHARS)}\n[… arquivo truncado …]` : content
    const section = `\n\n--- ARQUIVO ${file.path} ---\n${excerpt}\n--- FIM DO ARQUIVO ---`
    if (section.length > remaining) {
      const available = Math.max(0, remaining - `\n\n--- ARQUIVO ${file.path} ---\n--- FIM DO ARQUIVO ---`.length)
      if (available > 200) {
        context += `\n\n--- ARQUIVO ${file.path} ---\n${excerpt.slice(0, available)}\n[… contexto truncado …]\n--- FIM DO ARQUIVO ---`
        includedFiles += 1
      }
      break
    }
    context += section
    remaining -= section.length
    includedFiles += 1
  }

  context += `\n\nConteúdo enviado: ${includedFiles} de ${files.length} arquivos. Os outros caminhos aparecem na árvore, mas não tiveram o conteúdo incluído.`

  return {
    directoryName: handle.name,
    context,
    includedFiles,
    omittedFiles: Math.max(0, files.length - includedFiles),
  }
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
    const change = item as { path?: unknown; content?: unknown }
    if (
      typeof change.path !== 'string' ||
      !isSafeWorkspacePath(change.path) ||
      typeof change.content !== 'string' ||
      change.content.length > 100_000
    ) {
      throw new Error('A proposta contém um caminho ou conteúdo inválido.')
    }
    const normalizedPath = change.path.toLowerCase()
    if (seen.has(normalizedPath)) throw new Error(`O arquivo "${change.path}" aparece mais de uma vez na proposta.`)
    seen.add(normalizedPath)
    totalChars += change.content.length
    if (totalChars > 300_000) throw new Error('A proposta excede o limite total de conteúdo.')
    return { path: change.path, content: change.content }
  })

  return {
    summary: typeof value.summary === 'string' ? value.summary.slice(0, 2_000) : '',
    changes,
  }
}

export function visibleAgentOutput(output: string): string {
  return output.replace(/<workspace-changes>[\s\S]*?<\/workspace-changes>/gi, '').trim()
}

export async function applyWorkspaceChanges(changes: WorkspaceChange[]): Promise<void> {
  const root = state.handle
  if (!root) throw new Error('O diretório de trabalho não está selecionado.')
  if ((await permissionFor(root)) !== 'granted') {
    throw new Error('O acesso de gravação ao diretório expirou. Reautorize o acesso e tente novamente.')
  }

  for (const change of changes) {
    if (!isSafeWorkspacePath(change.path)) {
      throw new Error(`O caminho "${change.path}" não é permitido.`)
    }
    const segments = change.path.split('/')
    const fileName = segments.pop()
    if (!fileName) throw new Error(`O caminho "${change.path}" não identifica um arquivo.`)

    let directory = root
    for (const segment of segments) {
      directory = await directory.getDirectoryHandle(segment, { create: true })
    }
    const file = await directory.getFileHandle(fileName, { create: true })
    const writable = await file.createWritable()
    await writable.write(change.content)
    await writable.close()
  }
}
