export interface Choice { id: string; name: string; level: number; color?: string; ink?: string }

export const EXTRAS: Choice[] = [
  { id: 'garland', name: 'Sampaguita', level: 0 }, { id: 'antennas', name: 'Antennas', level: 0 }, { id: 'rack', name: 'Roof rack', level: 0 },
  { id: 'horns', name: 'Roof horns', level: 1 }, { id: 'lights', name: 'Party lights', level: 2 },
]

export const CHOICES = {
  trim: [
    { id: 'own', name: 'Original', level: 0 }, { id: 'red', name: 'Red', level: 0, color: '#c4161c' }, { id: 'blue', name: 'Blue', level: 0, color: '#1c3f94' }, { id: 'white', name: 'White', level: 0, color: '#eceae2' },
    { id: 'green', name: 'Green', level: 1, color: '#1f7a45' }, { id: 'brown', name: 'Brown', level: 1, color: '#6b3a1e' }, { id: 'purple', name: 'Purple', level: 2, color: '#5b2a86' }, { id: 'black', name: 'Black', level: 3, color: '#25262b' },
  ],
  art: [
    { id: 'plain', name: 'Plain', level: 0 }, { id: 'stripes', name: 'Stripes', level: 0 }, { id: 'waves', name: 'Taal waves', level: 1 }, { id: 'sun', name: 'Sun rays', level: 2 }, { id: 'fiesta', name: 'Fiesta', level: 3 },
  ],
  ornament: [
    { id: 'horse', name: 'Horse', level: 0 }, { id: 'none', name: 'None', level: 0 }, { id: 'horses', name: 'Two horses', level: 1 }, { id: 'star', name: 'Star', level: 2 },
  ],
  rims: [
    { id: 'chrome', name: 'Chrome', level: 0, color: '#eceff1' }, { id: 'black', name: 'Black', level: 1, color: '#2a2b2f' }, { id: 'blue', name: 'Blue', level: 2, color: '#2b5fc0' }, { id: 'gold', name: 'Gold', level: 4, color: '#dba637' },
  ],
  seats: [
    { id: 'red', name: 'Red', level: 0, color: '#7d1a24' }, { id: 'blue', name: 'Blue', level: 0, color: '#1f3b78' }, { id: 'green', name: 'Green', level: 1, color: '#1f5a3a' }, { id: 'tan', name: 'Tan', level: 2, color: '#a8794a' },
  ],
  sign: [
    { id: 'trim', name: 'Trim color', level: 0 }, { id: 'white', name: 'White', level: 0, color: '#f7f4ea', ink: '#c4161c' }, { id: 'black', name: 'Black', level: 0, color: '#17181c', ink: '#ffd23c' }, { id: 'blue', name: 'Blue', level: 1, color: '#1c3f94', ink: '#ffffff' },
  ],
  saying: [
    { id: 'route', name: 'Route places', level: 0 }, { id: 'INGAT SA BIYAHE', name: 'Ingat sa biyahe', level: 0 }, { id: 'BARYA LANG PO SA UMAGA', name: 'Barya lang po sa umaga', level: 0 },
    { id: 'GOD BLESS OUR TRIP', name: 'God bless our trip', level: 0 }, { id: 'ALA EH, SAKAY NA!', name: 'Ala eh, sakay na!', level: 1 },
  ],
} satisfies Record<string, Choice[]>

export type Part = keyof typeof CHOICES
export type Custom = Record<Part, string> & { name: string; extras: string[] }

export const NAME_LENGTH = 14
export const cleanName = (text: string) => text.toUpperCase().replace(/[^A-ZÑ0-9 !'&.-]/g, '').replace(/\s+/g, ' ').trimStart().slice(0, NAME_LENGTH)

export const pick = (part: Part, id: string): Choice => CHOICES[part].find((c) => c.id === id) ?? CHOICES[part][0]

export function allowed(saved: Partial<Custom> | undefined, level: number): Custom {
  const parts = Object.fromEntries((Object.keys(CHOICES) as Part[]).map((part) => {
    const choice = pick(part, saved?.[part] ?? '')
    return [part, choice.level <= level ? choice.id : CHOICES[part][0].id]
  })) as Record<Part, string>
  return { ...parts, name: cleanName(saved?.name ?? '').trim(), extras: EXTRAS.filter((e) => e.level <= level && saved?.extras?.includes(e.id)).map((e) => e.id) }
}

export const PART_NAMES: Record<Part, string> = { trim: 'Trim color', art: 'Side art', ornament: 'Hood ornament', rims: 'Wheel rims', seats: 'Seats', sign: 'Sign color', saying: 'Windshield sign' }

export const customUnlocks = () => [
  ...(Object.keys(CHOICES) as Part[]).flatMap((part) => CHOICES[part].map((c) => ({ level: c.level, name: `${PART_NAMES[part].toLowerCase()}: ${c.name}` }))),
  ...EXTRAS.map((e) => ({ level: e.level, name: e.name })),
]
