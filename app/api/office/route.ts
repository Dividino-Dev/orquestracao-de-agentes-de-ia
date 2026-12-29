import { prisma } from '@/lib/prisma'
import { jsonNoStore, readJsonObject } from '@/lib/copilot/http'
import type { Agent, Step, Task } from '@/components/office/types'

export const runtime = 'nodejs'

const OFFICE_STATE_ID = 'main'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isStep(value: unknown): value is Step {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    typeof value.agentId === 'string' &&
    typeof value.agentName === 'string' &&
    typeof value.agentRole === 'string' &&
    typeof value.instructions === 'string' &&
    typeof value.model === 'string' &&
    typeof value.approval === 'boolean' &&
    typeof value.status === 'string' &&
    typeof value.output === 'string' &&
    (value.error === null || typeof value.error === 'string') &&
    typeof value.note === 'string' &&
    (value.startedAt === null || isFiniteNumber(value.startedAt)) &&
    (value.finishedAt === null || isFiniteNumber(value.finishedAt))
  )
}

function isAgent(value: unknown): value is Agent {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.role === 'string' &&
    typeof value.instructions === 'string' &&
    typeof value.model === 'string' &&
    typeof value.approval === 'boolean' &&
    Array.isArray(value.workspaceSpaces) &&
    value.workspaceSpaces.every((space) => typeof space === 'string') &&
    isFiniteNumber(value.createdAt) &&
    (value.directoryAccess === undefined || isRecord(value.directoryAccess))
  )
}

function isTask(value: unknown): value is Task {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.brief === 'string' &&
    (value.pdf === undefined ||
      (isRecord(value.pdf) && typeof value.pdf.name === 'string' && typeof value.pdf.description === 'string')) &&
    typeof value.status === 'string' &&
    Array.isArray(value.steps) &&
    value.steps.every(isStep) &&
    isFiniteNumber(value.createdAt) &&
    isFiniteNumber(value.updatedAt)
  )
}

function parseJson<T>(value: string | null, fallback: T): T {
  if (value === null) return fallback
  return JSON.parse(value) as T
}

export async function GET() {
  try {
    const officeState = await prisma.officeState.findUnique({ where: { id: OFFICE_STATE_ID } })
    if (!officeState?.initialized) return jsonNoStore({ initialized: false })

    const agents = await prisma.agent.findMany({ orderBy: { position: 'asc' } })
    const tasks = await prisma.officeTask.findMany({
      orderBy: { position: 'asc' },
      include: { steps: { orderBy: { position: 'asc' } } },
    })

    return jsonNoStore({
      initialized: true,
      state: {
        agents: agents.map((agent) => ({
          id: agent.id,
          name: agent.name,
          role: agent.role,
          instructions: agent.instructions,
          model: agent.model,
          approval: agent.approval,
          workspaceSpaces: parseJson<string[]>(agent.workspaceSpaces, []),
          directoryAccess: parseJson<Agent['directoryAccess']>(agent.directoryAccess, undefined),
          createdAt: agent.createdAt,
        })),
        tasks: tasks.map((task) => ({
          id: task.id,
          title: task.title,
          brief: task.brief,
          pdf: parseJson<Task['pdf']>(task.pdf, undefined),
          status: task.status,
          createdAt: task.createdAt,
          updatedAt: task.updatedAt,
          steps: task.steps.map((step) => ({
            id: step.id,
            agentId: step.agentId,
            agentName: step.agentName,
            agentRole: step.agentRole,
            instructions: step.instructions,
            model: step.model,
            approval: step.approval,
            status: step.status,
            output: step.output,
            error: step.error,
            note: step.note,
            startedAt: step.startedAt,
            finishedAt: step.finishedAt,
          })),
        })),
      },
    })
  } catch {
    return jsonNoStore({ error: 'Não foi possível ler os dados do escritório no banco.' }, 500)
  }
}

export async function PUT(req: Request) {
  const body = await readJsonObject(req)
  if (
    !body ||
    !Array.isArray(body.agents) ||
    body.agents.length > 100 ||
    !body.agents.every(isAgent) ||
    !Array.isArray(body.tasks) ||
    body.tasks.length > 40 ||
    !body.tasks.every(isTask)
  ) {
    return jsonNoStore({ error: 'Estado do escritório inválido.' }, 400)
  }

  const agents = body.agents
  const tasks = body.tasks

  try {
    await prisma.$transaction(async (transaction) => {
      await transaction.officeTaskStep.deleteMany()
      await transaction.officeTask.deleteMany()
      await transaction.agent.deleteMany()

      if (agents.length > 0) {
        await transaction.agent.createMany({
          data: agents.map((agent, position) => ({
            id: agent.id,
            name: agent.name,
            role: agent.role,
            instructions: agent.instructions,
            model: agent.model,
            approval: agent.approval,
            workspaceSpaces: JSON.stringify(agent.workspaceSpaces),
            directoryAccess: agent.directoryAccess ? JSON.stringify(agent.directoryAccess) : null,
            createdAt: agent.createdAt,
            position,
          })),
        })
      }

      if (tasks.length > 0) {
        await transaction.officeTask.createMany({
          data: tasks.map((task, position) => ({
            id: task.id,
            title: task.title,
            brief: task.brief,
            pdf: task.pdf ? JSON.stringify(task.pdf) : null,
            status: task.status,
            createdAt: task.createdAt,
            updatedAt: task.updatedAt,
            position,
          })),
        })
      }

      const steps = tasks.flatMap((task) =>
        task.steps.map((step, position) => ({
          id: step.id,
          taskId: task.id,
          position,
          agentId: step.agentId,
          agentName: step.agentName,
          agentRole: step.agentRole,
          instructions: step.instructions,
          model: step.model,
          approval: step.approval,
          status: step.status,
          output: step.output,
          error: step.error,
          note: step.note,
          startedAt: step.startedAt,
          finishedAt: step.finishedAt,
        })),
      )
      if (steps.length > 0) await transaction.officeTaskStep.createMany({ data: steps })

      await transaction.officeState.upsert({
        where: { id: OFFICE_STATE_ID },
        create: { id: OFFICE_STATE_ID, initialized: true },
        update: { initialized: true },
      })
    })

    return jsonNoStore({ saved: true })
  } catch {
    return jsonNoStore({ error: 'Não foi possível salvar os dados do escritório no banco.' }, 500)
  }
}