import type { CopilotConnection, ModelInfo } from '@/lib/copilot/protocol'
import type { WorkspaceSpace } from './workspace'

export type { CopilotConnection, ModelInfo }

export type AgentDirectoryAccess = {
  enabled: boolean
  legacyAreasDismissed?: boolean
  spaces: Array<{ space: WorkspaceSpace; description: string }>
  directories: Array<{ id: string; name: string; description: string; write?: boolean }>
}

export type Agent = {
  id: string
  name: string
  role: string
  instructions: string
  model: string
  approval: boolean
  inPipeline?: boolean
  workspaceSpaces: WorkspaceSpace[]
  directoryAccess?: AgentDirectoryAccess
  createdAt: number
}

export type StepStatus = 'pending' | 'working' | 'awaiting_approval' | 'done' | 'failed'

export type Step = {
  id: string
  agentId: string
  agentName: string
  agentRole: string
  instructions: string
  model: string
  approval: boolean
  status: StepStatus
  output: string
  error: string | null
  note: string
  startedAt: number | null
  finishedAt: number | null
}

export type TaskStatus = 'queued' | 'running' | 'awaiting_approval' | 'done' | 'failed' | 'cancelled'

export type Task = {
  id: string
  title: string
  brief: string
  pdf?: { name: string; description: string }
  status: TaskStatus
  steps: Step[]
  createdAt: number
  updatedAt: number
}

export type OfficeState = {
  version: 2
  connection: CopilotConnection | null
  agents: Agent[]
  tasks: Task[]
}

export const STEP_STATUS_LABEL: Record<StepStatus, string> = {
  pending: 'na fila',
  working: 'trabalhando',
  awaiting_approval: 'aguardando revisão',
  done: 'concluído',
  failed: 'falhou',
}

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  queued: 'na fila',
  running: 'em execução',
  awaiting_approval: 'aguardando aprovação',
  done: 'concluída',
  failed: 'falhou',
  cancelled: 'cancelada',
}
