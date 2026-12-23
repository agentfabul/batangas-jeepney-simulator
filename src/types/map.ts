export type Pt = [number, number]

export type RoadClass = 'trunk' | 'primary' | 'secondary' | 'tertiary' | 'minor' | 'service' | 'foot'

export interface OverviewRoad { c: RoadClass; w: number; o: 0 | 1; n?: string; p: number[] }

export interface RouteStop { name: string; along: number; x: number; z: number }

export interface RouteDirection {
  id: 'A' | 'B'
  from: string
  to: string
  pts: number[]
  length: number
  stops: RouteStop[]
  filledMetres: number
}

export interface RouteData { id: string; code: string; note: string; osmRelation?: number; directions: RouteDirection[] }

export interface MapOverview {
  origin: { lat: number; lon: number }
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
  chunkSize: number
  chunks: string[]
  roads: OverviewRoad[]
  routes: RouteData[]
  signals: number[]
  crossings: number[]
}

export type BuildingKind =
  | 'house' | 'shop' | 'block' | 'school' | 'church' | 'civic' | 'market' | 'warehouse' | 'canopy' | 'mall'

export interface ChunkBuilding {
  p: number[]
  k: BuildingKind
  l: number
  f: number
  s: number
  n?: string[]
}

export interface ChunkRoad { c: RoadClass; w: number; p: number[] }

export interface ChunkArea { k: 'field' | 'water' | 'park' | 'pitch' | 'paved' | 'cemetery'; p: number[] }

export interface ChunkSign { x: number; z: number; a: number; n: string; t: 'school' | 'church' | 'civic' | 'market' | 'hospital' | 'terminal' | 'park' | 'brand' }

export interface MapChunk {
  g: [number, number, number, number]
  roads: ChunkRoad[]
  dashes: number[]
  buildings: ChunkBuilding[]
  areas: ChunkArea[]
  trees: number[]
  poles: number[]
  lamps: number[]
  crossings: number[]
  signs: ChunkSign[]
}
