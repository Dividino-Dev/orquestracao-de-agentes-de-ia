import { NextResponse } from 'next/server'

import { CopilotError } from './github'

export function jsonNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function readJsonObject(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const data = await req.json()
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null
    return data as Record<string, unknown>
  } catch {
    return null
  }
}

export function toErrorResponse(error: unknown, fallback: string): { status: number; body: { error: string } } {
  if (error instanceof CopilotError) {
    return { status: error.status, body: { error: error.message } }
  }
  return { status: 500, body: { error: fallback } }
}
