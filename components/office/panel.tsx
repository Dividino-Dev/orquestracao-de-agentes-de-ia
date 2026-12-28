import type { ComponentProps, ReactNode } from 'react'

import { cn } from '@/lib/utils'

export function Panel({ className, ...props }: ComponentProps<'section'>) {
  return <section className={cn('rounded-xl border border-border bg-card', className)} {...props} />
}

type PanelHeaderProps = {
  eyebrow: string
  title: string
  hint?: string
  aside?: ReactNode
  titleId?: string
}

export function PanelHeader({ eyebrow, title, hint, aside, titleId }: PanelHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pb-1 pt-4">
      <div className="min-w-0">
        <p className="eyebrow text-muted-foreground">{eyebrow}</p>
        <h2 id={titleId} className="mt-1 text-[15px] font-semibold tracking-tight text-foreground">
          {title}
        </h2>
        {hint ? <p className="mt-1 max-w-prose text-[13px] leading-relaxed text-muted-foreground">{hint}</p> : null}
      </div>
      {aside ? <div className="shrink-0 pt-0.5">{aside}</div> : null}
    </div>
  )
}
