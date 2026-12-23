export const RED = '#c4161c'
export const YELLOW = '#ffc21a'

export interface RouteCard {
  id: string; name: string; body: string; colorName: 'Red' | 'Yellow'; note: string
  level: number; sign: string; via: string
}

export const FIRST_ROUTE = 'alangilan-bayan'

export const ROUTES: RouteCard[] = [
  { id: FIRST_ROUTE, name: 'Alangilan – Bayan', body: YELLOW, colorName: 'Yellow', note: 'Highway', level: 0, sign: 'ALANGILAN – BAYAN', via: 'ALANGILAN • HIGHWAY • BAYAN' },
  { id: 'balagtas-bayan', name: 'Balagtas – Bayan', body: YELLOW, colorName: 'Yellow', note: 'North Bayan', level: 1, sign: 'BALAGTAS – BAYAN', via: 'BALAGTAS • HILLTOP • BAYAN' },
  { id: 'rosario-batangas', name: 'Rosario – Batangas City', body: RED, colorName: 'Red', note: 'Through Ibaan', level: 2, sign: 'ROSARIO – BATANGAS', via: 'ROSARIO • IBAAN • BATANGAS' },
  { id: 'lipa-batangas', name: 'Lipa – Batangas City', body: RED, colorName: 'Red', note: 'Through San Jose', level: 3, sign: 'LIPA – BATANGAS', via: 'LIPA • SAN JOSE • BATANGAS' },
]

export const routeCard = (id: string) => ROUTES.find((r) => r.id === id)!
