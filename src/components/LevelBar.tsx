import { levelAt, LEVELS } from '../game/career/rules.ts'

export function LevelBar({ xp }: { xp: number }) {
  const level = levelAt(xp), next = LEVELS[level + 1]
  const from = LEVELS[level].xp, part = next ? (xp - from) / (next.xp - from) : 1
  return (
    <div>
      <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-xl font-bold"><span>{LEVELS[level].name}</span><span className="text-lg tabular-nums">{next ? `${xp} / ${next.xp} XP` : `${xp} XP`}</span></p>
      <div role="progressbar" aria-label="Experience" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)} className="mt-1 h-3 overflow-hidden rounded bg-paper/20"><div className="h-full bg-sun" style={{ width: `${part * 100}%` }} /></div>
      <p className="mt-1 text-base text-paper/80">{next ? `Next: ${next.name}` : 'You reached the highest level.'}</p>
    </div>
  )
}
