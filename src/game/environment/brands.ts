const STYLES: [RegExp, string, string][] = [
  [/7-eleven/i, '#00713d', '#ffffff'], [/^(the )?sm\b|hypermarket/i, '#0a3aa0', '#ffffff'], [/walter ?mart/i, '#d71920', '#ffffff'],
  [/robinson/i, '#00853e', '#ffffff'], [/puregold/i, '#006b3f', '#ffd400'], [/savemore/i, '#0057b8', '#ffd400'], [/jollibee/i, '#d4141b', '#ffffff'],
  [/mcdonald/i, '#c8102e', '#ffc72c'], [/mang inasal/i, '#0b7a35', '#ffe000'], [/chowking/i, '#c8102e', '#ffd200'], [/kfc/i, '#b00020', '#ffffff'],
  [/mercury/i, '#ffffff', '#c8102e'], [/alfamart/i, '#ffffff', '#d71920'], [/uncle john/i, '#f58220', '#ffffff'], [/watsons/i, '#009aa6', '#ffffff'],
  [/^bdo/i, '#0b2c8a', '#ffcc00'], [/^bpi/i, '#a6192e', '#ffffff'], [/metrobank/i, '#0a2f87', '#ffffff'], [/landbank/i, '#00843d', '#ffffff'],
  [/petron/i, '#0a3aa0', '#ffffff'], [/shell/i, '#ffd200', '#d4141b'], [/caltex|total/i, '#c8102e', '#ffffff'], [/palawan/i, '#006837', '#ffe000'],
  [/wilcon/i, '#0a3aa0', '#ffd400'], [/shopwise/i, '#e35205', '#ffffff'], [/citimart/i, '#d71920', '#ffe45c'], [/starbucks/i, '#00603c', '#ffffff'],
]
const OTHERS: [string, string][] = [
  ['#1c3f94', '#ffffff'], ['#f8f0dc', '#7a1212'], ['#0b6e4f', '#ffe45c'], ['#ffc21a', '#14171f'], ['#7b2d8b', '#ffffff'], ['#ffffff', '#1c3f94'], ['#b45309', '#ffffff'],
]

export function brandStyle(name: string): [string, string] {
  const known = STYLES.find(([pattern]) => pattern.test(name))
  if (known) return [known[1], known[2]]
  let hash = 0
  for (const c of name) hash = (hash * 31 + c.charCodeAt(0)) >>> 0
  return OTHERS[hash % OTHERS.length]
}

export const isKnownBrand = (name: string) => STYLES.some(([pattern]) => pattern.test(name))
