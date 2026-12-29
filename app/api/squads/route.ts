import { randomUUID } from 'node:crypto'

import { jsonNoStore, readJsonObject } from '@/lib/copilot/http'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const [squads, counts, pipelineCounts] = await Promise.all([
      prisma.squad.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.officeTask.groupBy({ by: ['squadId'], _count: { _all: true } }),
      prisma.agent.groupBy({ by: ['squadId'], where: { inPipeline: true }, _count: { _all: true } }),
    ])
    const taskCounts = new Map(counts.map((count) => [count.squadId, count._count._all]))
    const agentCounts = new Map(pipelineCounts.map((count) => [count.squadId, count._count._all]))
    return jsonNoStore({ squads: squads.map((squad) => ({
      id: squad.id,
      name: squad.name,
      taskCount: taskCounts.get(squad.id) ?? 0,
      pipelineAgentCount: agentCounts.get(squad.id) ?? 0,
    })) })
  } catch {
    return jsonNoStore({ error: 'Não foi possível carregar os squads.' }, 500)
  }
}

export async function POST(request: Request) {
  const body = await readJsonObject(request)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (!name || name.length > 100) return jsonNoStore({ error: 'Informe um nome com até 100 caracteres.' }, 400)

  try {
    const squad = await prisma.squad.create({ data: { id: randomUUID(), name } })
    return jsonNoStore({ squad: { id: squad.id, name: squad.name, taskCount: 0, pipelineAgentCount: 0 } }, 201)
  } catch {
    return jsonNoStore({ error: 'Não foi possível criar o squad.' }, 500)
  }
}

export async function PATCH(request: Request) {
  const body = await readJsonObject(request)
  const id = typeof body?.id === 'string' ? body.id : ''
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (!id || !name || name.length > 100) return jsonNoStore({ error: 'Informe um nome com até 100 caracteres.' }, 400)

  try {
    const result = await prisma.squad.updateMany({ where: { id }, data: { name } })
    if (result.count === 0) return jsonNoStore({ error: 'Squad não encontrado.' }, 404)
    return jsonNoStore({ squad: { id, name } })
  } catch {
    return jsonNoStore({ error: 'Não foi possível alterar o nome do squad.' }, 500)
  }
}

export async function DELETE(request: Request) {
  const body = await readJsonObject(request)
  const id = typeof body?.id === 'string' ? body.id.trim() : ''
  if (!id || id.length > 200) return jsonNoStore({ error: 'Squad inválido.' }, 400)

  try {
    const deleted = await prisma.$transaction(async (transaction) => {
      const squad = await transaction.squad.findUnique({ where: { id }, select: { id: true } })
      if (!squad) return false
      await transaction.officeTaskStep.deleteMany({ where: { task: { squadId: id } } })
      await transaction.officeTask.deleteMany({ where: { squadId: id } })
      await transaction.agent.deleteMany({ where: { squadId: id } })
      await transaction.officeState.deleteMany({ where: { id } })
      await transaction.squad.delete({ where: { id } })
      return true
    })
    if (!deleted) return jsonNoStore({ error: 'Squad não encontrado.' }, 404)
    return jsonNoStore({ deleted: true })
  } catch {
    return jsonNoStore({ error: 'Não foi possível excluir o squad.' }, 500)
  }
}