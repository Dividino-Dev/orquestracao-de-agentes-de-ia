import type { ReactNode } from 'react'

type Block = { kind: 'prose' | 'code'; lang: string; text: string }

function toBlocks(text: string): Block[] {
  const blocks: Block[] = []
  let buffer: string[] = []
  let inCode = false
  let lang = ''

  for (const line of text.split('\n')) {
    if (line.trimStart().startsWith('```')) {
      if (inCode) {
        blocks.push({ kind: 'code', lang, text: buffer.join('\n') })
        buffer = []
        inCode = false
        lang = ''
      } else {
        if (buffer.length > 0) blocks.push({ kind: 'prose', lang: '', text: buffer.join('\n') })
        buffer = []
        inCode = true
        lang = line.trim().slice(3).trim()
      }
      continue
    }
    buffer.push(line)
  }

  if (buffer.length > 0) {
    blocks.push(inCode ? { kind: 'code', lang, text: buffer.join('\n') } : { kind: 'prose', lang: '', text: buffer.join('\n') })
  }
  return blocks
}

function Prose({ text }: { text: string }) {
  const nodes: ReactNode[] = []
  let paragraph: string[] = []

  const flush = () => {
    const content = paragraph.join('\n').trim()
    paragraph = []
    if (!content) return
    nodes.push(
      <p key={nodes.length} className="whitespace-pre-wrap">
        {content}
      </p>,
    )
  }

  text.split('\n').forEach((line) => {
    const heading = /^#{1,6}\s+(.*)$/.exec(line)
    const bullet = /^[-*]\s+(.*)$/.exec(line)
    if (heading) {
      flush()
      nodes.push(
        <p key={nodes.length} className="pt-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-foreground">
          {heading[1]}
        </p>,
      )
    } else if (bullet) {
      flush()
      nodes.push(
        <p key={nodes.length} className="flex gap-2">
          <span aria-hidden className="text-muted-foreground">
            ·
          </span>
          <span className="min-w-0 flex-1">{bullet[1]}</span>
        </p>,
      )
    } else if (!line.trim()) {
      flush()
    } else {
      paragraph.push(line)
    }
  })
  flush()

  return <>{nodes}</>
}

// Renderização mínima e barata de Markdown: blocos de código e parágrafos,
// o suficiente para ler as entregas dos agentes sem dependências extras.
export function MarkdownLite({ text }: { text: string }) {
  return (
    <div className="space-y-2.5 text-[13.5px] leading-relaxed text-foreground/90">
      {toBlocks(text).map((block, index) =>
        block.kind === 'code' ? (
          <figure key={index} className="overflow-hidden rounded-md border border-border bg-primary text-primary-foreground">
            {block.lang ? (
              <figcaption className="border-b border-white/10 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-primary-foreground/60">
                {block.lang}
              </figcaption>
            ) : null}
            <pre className="scroll-slim overflow-x-auto px-3 py-2.5 font-mono text-[12px] leading-relaxed">
              <code>{block.text}</code>
            </pre>
          </figure>
        ) : (
          <Prose key={index} text={block.text} />
        ),
      )}
    </div>
  )
}
