import { type Mistake, MISTAKES } from '../game/career/record.ts'

export function Mistakes({ counts }: { counts: Partial<Record<Mistake, number>> }) {
  const list = Object.entries(counts) as [Mistake, number][]
  if (!list.length) return <p className="text-lg">No driving mistakes.</p>
  return (
    <ul className="text-lg short:text-base">
      {list.map(([kind, n]) => <li key={kind} className="flex justify-between gap-4"><span>{MISTAKES[kind].label}{n > 1 && ` × ${n}`}</span><span className="font-bold tabular-nums">−{MISTAKES[kind].points * n}</span></li>)}
    </ul>
  )
}
