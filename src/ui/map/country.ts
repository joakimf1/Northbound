// What a map needs to know of a country: the shape of the ground, what grows
// there, where water runs, what people have built and what it is all called.
// sheet.ts draws any country from this alike; the numbers come from the same
// modules that build the world, so the map cannot drift away from it.
import type { Area, Height } from './field.ts'

export type Point = readonly [x: number, z: number]

/** What covers the ground at a spot. */
export const cover = { open: 0, spruce: 1, birch: 2, marsh: 3, rock: 4, sand: 5, lava: 6, ice: 7 } as const
export type Cover = (typeof cover)[keyof typeof cover]

export interface MapTree {
  x: number
  z: number
  /** Height in metres. */
  size: number
  broad: boolean
}

export interface Stream {
  /** From the spring to the mouth: where, and metres across. */
  points: readonly (readonly [x: number, z: number, width: number])[]
}

export interface Lake {
  x: number
  z: number
  /** Water stands wherever the ground is under `level` within `reach`. */
  reach: number
  level: number
}

export interface Way {
  kind: 'road' | 'lane' | 'path'
  points: readonly Point[]
}

export interface Roof {
  x: number
  z: number
  w: number
  d: number
  yaw: number
  finish: 'turf' | 'shingle' | 'board' | 'log' | 'open'
}

export interface Field {
  x: number
  z: number
  w: number
  d: number
  yaw?: number
}

/** A landing or a bridge: planks from one end to the other. */
export interface Deck {
  from: Point
  to: Point
  width: number
}

export type SignKind =
  | 'town' | 'sign' | 'kiln' | 'stone' | 'rack' | 'camp' | 'cache' | 'logs' | 'cart' | 'mine'
  | 'mound' | 'boat' | 'fish' | 'target' | 'spring' | 'falls' | 'cave' | 'beacon' | 'ruin' | 'steam' | 'birds' | 'plain'

/** A place with a mark of its own. */
export interface Sign {
  id: string
  x: number
  z: number
  kind: SignKind
  name: string
  /** Shown from this scale on, in pixels a metre; the name from `named` on. */
  from: number
  named?: number
  /** Not shown any closer than this. */
  to?: number
  /** Where the name goes if there is room: other sides are tried after it. */
  side?: 'left' | 'right' | 'above' | 'below'
  /** A stopping place by the road: a small name in italics. */
  stop?: boolean
  /** 1 is named first and from farthest off, 3 only where there is room to
   * spare; 2 if left out. */
  rank?: 1 | 2 | 3
  /** From its middle to the walls east and south, in metres. */
  half?: readonly [number, number]
}

export interface Name {
  text: string
  x: number
  z: number
  kind: 'sea' | 'country' | 'land' | 'water' | 'top'
  /** Letters this high in pixels where the name first shows. */
  size: number
  from: number
  to: number
  /** Radians clockwise from level. */
  angle?: number
  /** Extra space between the letters, in ems. */
  spread?: number
}

export type CountryId = 'hrafnfjord' | 'westreach'

export interface Country {
  id: CountryId
  name: string
  /** As far as the sheet can be moved. */
  bounds: Area
  height: Height
  cover(x: number, z: number, y: number): Cover
  /** The trees that stand in an area, for the closest scales. */
  trees(area: Area): Iterable<MapTree>
  /** Woods end and bare fell begins about here, in metres. */
  treeline: number
  /** Snow lies all year above this. */
  snowline: number
  streams: readonly Stream[]
  lakes: readonly Lake[]
  ways: readonly Way[]
  roofs: readonly Roof[]
  fields: readonly Field[]
  decks: readonly Deck[]
  signs: readonly Sign[]
  names: readonly Name[]
  /** Lines over water: the ferry and the coastal passage. */
  passages: readonly (readonly Point[])[]
}

export const within = (area: Area, x: number, z: number, pad = 0) =>
  x >= area.x0 - pad && x <= area.x1 + pad && z >= area.z0 - pad && z <= area.z1 + pad
