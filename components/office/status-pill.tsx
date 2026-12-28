import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

import type { StepStatus, TaskStatus } from './types'

export type Tone = 'neutral' | 'brand' | 'warning' | 'success' | 'danger'

const TONES: Record<Tone, string> = {
  neutral: 'border-border bg-secondary text-muted-foreground',
  brand: 'border-brand/25 bg-brand-soft text-brand',
  warning: 'border-warning bg-warning-soft text-warning-foreground',
  success: 'border-success/25 bg-success-soft text-success',
  danger: 'border-destructive/25 bg-destructive/10 text-destructive',
}

export function taskTone(status: TaskStatus): Tone {
  switch (status) {
    case 'running':
      return 'brand'
    case 'awaiting_approval':
      return 'warning'
    case 'done':
      return 'success'
    case 'failed':
      return 'danger'
    default:
      return 'neutral'
  }
}

export function stepTone(status: StepStatus): Tone {
  switch (status) {
    case 'working':
      return 'brand'
    case 'awaiting_approval':
      return 'warning'
    case 'done':
      return 'success'
    case 'failed':
      return 'danger'
    default:
      return 'neutral'
  }
}

export function StatusPill({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded border px-1.5 py-0.5 font-mono text-[11px] uppercase leading-[1.4] tracking-[0.08em]',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
