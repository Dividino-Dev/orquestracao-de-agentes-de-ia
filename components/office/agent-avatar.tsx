import { Plus, UserRound } from 'lucide-react'

import { cn } from '@/lib/utils'

const avatarTones = [
  'bg-rose-100 text-rose-700',
  'bg-sky-100 text-sky-700',
  'bg-amber-100 text-amber-800',
  'bg-emerald-100 text-emerald-800',
  'bg-orange-100 text-orange-800',
  'bg-cyan-100 text-cyan-800',
]

type AgentAvatarProps = {
  name: string
  size?: 'sm' | 'md'
  showAdd?: boolean
}

export function AgentAvatar({ name, size = 'md', showAdd = false }: AgentAvatarProps) {
  const firstCharacter = Array.from(name)[0]?.codePointAt(0) ?? 0
  const tone = avatarTones[firstCharacter % avatarTones.length]

  return (
    <span
      aria-hidden
      className={cn(
        'relative grid shrink-0 place-items-center rounded-full border border-black/5',
        size === 'sm' ? 'size-9' : 'size-14',
        tone,
      )}
    >
      <UserRound className={size === 'sm' ? 'size-5' : 'size-7'} strokeWidth={1.7} />
      {showAdd ? (
        <span className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full border-2 border-card bg-brand text-white">
          <Plus className="size-3" />
        </span>
      ) : null}
    </span>
  )
}