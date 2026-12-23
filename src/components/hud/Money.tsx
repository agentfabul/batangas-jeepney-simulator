import type { ReactNode } from 'react'
import { peso } from '../../game/passengers/fares.ts'

const BILLS: Record<number, { paper: string; ink: string; deep: string }> = {
  20: { paper: '#f7dcb4', ink: '#d9762b', deep: '#8f4312' },
  50: { paper: '#f6cfc8', ink: '#c9434d', deep: '#7c1d2a' },
  100: { paper: '#ddd3ee', ink: '#7c62b3', deep: '#432c78' },
}
const COINS: Record<number, { size: number; rim: string; face: string; ink: string }> = {
  20: { size: 46, rim: '#c9ccd0', face: '#d6b25a', ink: '#6d5215' },
  10: { size: 43, rim: '#b4b8bd', face: '#d9dcdf', ink: '#4d5359' },
  5: { size: 39, rim: '#a9adb2', face: '#d2d5d9', ink: '#4d5359' },
  1: { size: 36, rim: '#a2a6ab', face: '#cdd0d4', ink: '#4d5359' },
  0.25: { size: 30, rim: '#a2a6ab', face: '#cfd2d6', ink: '#4d5359' },
}

const WAVES = Array.from({ length: 9 }, (_, i) => `M0 ${8 + i * 9} C 40 ${-6 + i * 9}, 70 ${24 + i * 9}, 105 ${8 + i * 9} S 170 ${-4 + i * 9}, 200 ${10 + i * 9}`).join(' ')
const STARS = [[146, 17], [182, 17], [164, 53]]
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315]

const Sun = ({ x, y, size, color }: { x: number; y: number; size: number; color: string }) => (
  <g transform={`translate(${x} ${y}) scale(${size / 13})`} fill={color}>
    <circle r="5" />
    {RAYS.map((a) => <path key={a} d="M-1.9 -6L-1.2 -12 0 -13.5 1.2 -12 1.9 -6z" transform={`rotate(${a})`} />)}
  </g>
)

const VIEWS: Record<number, (ink: string, deep: string, paper: string) => ReactNode> = {
  20: (ink, deep, paper) => (
    <>
      <path d="M46 40l14-14 12 9 14-15 26 22v40H46z" fill={ink} opacity=".55" />
      <path d="M44 76V46q18-8 34 0t36-2v32z" fill={deep} />
      <path d="M44 51q18-8 34 0t36-2M44 57q18-8 34 0t36-2M44 63q18-8 34 0t36-2M44 69q18-8 34 0t36-2" fill="none" stroke={paper} strokeWidth="1.6" />
    </>
  ),
  50: (ink, deep, paper) => (
    <>
      <path d="M44 50l16-10 20 4 16-7 18 11v6H44z" fill={ink} opacity=".5" />
      <path d="M52 56l17-22 5 3 5-4 6 1 19 22z" fill={deep} /><path d="M69 34l5 3 5-4 6 1-3 6-5-2-4 4z" fill={ink} />
      <path d="M44 56h70v20H44z" fill={ink} opacity=".75" /><path d="M50 61h22M80 60h24M56 66h30M92 67h12" stroke={paper} strokeWidth="1.4" />
    </>
  ),
  100: (ink, deep, paper) => (
    <>
      <path d="M44 62Q66 56 75 24h6Q90 56 114 62v14H44z" fill={deep} /><path d="M75 24h6l3 11-4 5-3-4-4 5-2-5z" fill={paper} />
      <path d="M80 23q6-7 15-5-4 6-13 6z" fill={ink} opacity=".6" /><path d="M44 64q18-6 36 0t34-1v13H44z" fill={ink} />
    </>
  ),
}

function Bill({ value }: { value: number }) {
  const { paper, ink, deep } = BILLS[value]
  const id = `paper-${value}`
  return (
    <svg viewBox="0 0 200 86" className="h-full w-auto drop-shadow-md" role="img" aria-label={`${peso(value)} bill`}>
      <defs>
        <linearGradient id={id}>
          <stop offset="0" stopColor={ink} stopOpacity=".55" /><stop offset=".45" stopColor={paper} /><stop offset="1" stopColor={ink} stopOpacity=".4" />
        </linearGradient>
        <clipPath id={`${id}-view`}><circle cx="78" cy="45" r="26" /></clipPath>
      </defs>
      <rect width="200" height="86" rx="2" fill="#fbf6ea" />
      <rect width="200" height="86" rx="2" fill={`url(#${id})`} />
      <path d={WAVES} fill="none" stroke={ink} strokeWidth=".7" opacity=".6" />
      <rect x="3.5" y="3.5" width="193" height="79" fill="none" stroke={deep} strokeWidth="1" opacity=".7" />
      <rect x="137" y="1" width="3" height="84" fill="#dfe4e6" /><path d="M138.5 1v84" stroke={deep} strokeWidth="1.2" strokeDasharray="6 5" opacity=".65" />
      <circle cx="78" cy="45" r="30" fill={paper} stroke={deep} strokeWidth="1" />
      <circle cx="78" cy="45" r="26.5" fill="none" stroke={ink} strokeWidth="1.2" strokeDasharray="1.5 1.5" />
      <g clipPath={`url(#${id}-view)`}>{VIEWS[value](ink, deep, paper)}</g>
      <Sun x={164} y={33} size={13} color={deep} />
      {STARS.map(([x, y]) => <path key={x} d="M0 -3.2L.9 -1 3.1 -.9 1.4 .5 2 2.7 0 1.4 -2 2.7 -1.4 .5 -3.1 -.9 -.9 -1z" transform={`translate(${x} ${y})`} fill={deep} />)}
      <g fill={deep} fontFamily="Barlow Condensed, sans-serif" fontWeight="700">
        <text x="8" y="27" fontSize="25">{value}</text><text x="192" y="77" fontSize="27" textAnchor="end">{value}</text>
        <text x="92" y="11.5" fontSize="7.6" textAnchor="middle" letterSpacing=".4">REPUBLIKA NG PILIPINAS</text>
        <text x="8" y="71" fontSize="10">PISO</text><text x="8" y="79" fontSize="6.5">PANG-LARO</text>
      </g>
    </svg>
  )
}

function Coin({ value }: { value: number }) {
  const { size, rim, face, ink } = COINS[value]
  return (
    <svg viewBox="0 0 50 50" style={{ height: size, width: size }} className="shrink-0 drop-shadow-md" role="img" aria-label={`${peso(value)} coin`}>
      <defs><radialGradient id={`coin-${value}`} cx=".35" cy=".3" r=".9"><stop offset="0" stopColor="#fff" /><stop offset=".5" stopColor={face} /><stop offset="1" stopColor={rim} /></radialGradient></defs>
      <circle cx="25" cy="25" r="24.5" fill={rim} stroke={ink} strokeWidth=".8" />
      <circle cx="25" cy="25" r="23" fill="none" stroke={ink} strokeWidth="1.6" strokeDasharray=".9 1.5" opacity=".55" />
      <circle cx="25" cy="25" r={value === 20 ? 17 : 20.5} fill={`url(#coin-${value})`} stroke={ink} strokeWidth=".6" />
      <g opacity=".22"><Sun x={25} y={25} size={value === 20 ? 15 : 18} color={ink} /></g>
      <g fill={ink} textAnchor="middle" fontFamily="Barlow Condensed, sans-serif" fontWeight="700">
        <text x="25" y={value < 1 ? 31 : 32} fontSize={value < 1 ? 18 : 23}>{value < 1 ? '25' : value}</text>
        <text x="25" y={value === 20 ? 39 : 41} fontSize="7">{value < 1 ? 'SENTIMO' : 'PISO'}</text>
      </g>
    </svg>
  )
}

export const Money = ({ value, bill = value >= 50 }: { value: number; bill?: boolean }) => (bill ? <Bill value={value} /> : <Coin value={value} />)
