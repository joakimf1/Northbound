// Westreach as the map knows it, gathered from the modules that build it.
// All names are working names.
import { bounds, cover as coverAt, falls, gully, growth, height, lake, mouth, outlet, places, river, riverHalf, span, springs, stacks, ways } from '../../westreach/land.ts'
import { boats, bridge, fold, houses, jetty, racks } from '../../westreach/fossavik.ts'
import { logs, vein } from '../../westreach/spots.ts'
import type { Page } from './atlas.ts'
import { cover, type Country, type MapTree, type Name, type Sign } from './country.ts'

const kinds = {
  sand: cover.sand, field: cover.open, heath: cover.open, moss: cover.lava, birch: cover.birch, marsh: cover.marsh, rock: cover.rock, sinter: cover.rock,
} as const

const signs: readonly Sign[] = [
  { id: 'fossavik', x: -26, z: 16, kind: 'town', name: 'Fossavik', from: 0, to: 2.2, side: 'left' },
  { id: 'west-jetty', x: places.jetty.x, z: places.jetty.z + 14, kind: 'plain', name: 'Jetty', from: 1.8, named: 2.2, side: 'right', rank: 1, half: [1.4, 0] },
  { id: 'west-falls', x: falls.x, z: falls.z + 4, kind: 'falls', name: 'The Foss', from: 0.4, named: 0.7, side: 'left', rank: 1 },
  { id: 'west-gully', x: gully.x, z: gully.z, kind: 'plain', name: 'Old gully', from: 1.2, side: 'right' },
  { id: 'west-spring', x: springs[0]!.x, z: springs[0]!.z, kind: 'steam', name: 'Warm springs', from: 0.4, named: 0.7, side: 'right', rank: 1 },
  { id: 'west-columns', x: places.columns.x, z: places.columns.z + 14, kind: 'plain', name: 'The Organ', from: 0.7, side: 'above' },
  { id: 'west-hermit', x: places.hermit.x, z: places.hermit.z, kind: 'ruin', name: 'Hermit’s cell', from: 0.5, named: 0.9, side: 'left' },
  { id: 'west-cliffs', x: places.cliffs.x, z: places.cliffs.z, kind: 'birds', name: 'Auk cliffs', from: 0.5, named: 0.9, side: 'right' },
  { id: 'west-hall', x: houses[0]!.x, z: houses[0]!.z, kind: 'plain', name: 'Thorhalla’s hall', from: 1.8, named: 2.2, side: 'left', rank: 1, half: [9, 5] },
  { id: 'west-loom', x: houses[1]!.x, z: houses[1]!.z, kind: 'plain', name: 'Loom house', from: 2.6, side: 'right', rank: 2, half: [4.6, 3.6] },
  { id: 'west-finn', x: houses[2]!.x, z: houses[2]!.z, kind: 'plain', name: 'Finn’s house', from: 2.6, side: 'left', rank: 2, half: [3.4, 4.2] },
  { id: 'west-forge', x: houses[3]!.x, z: houses[3]!.z, kind: 'plain', name: 'Forge', from: 2.6, side: 'right', rank: 2, half: [3.8, 3.2] },
  { id: 'west-boats', x: houses[4]!.x, z: houses[4]!.z, kind: 'plain', name: 'Boat house', from: 2.6, side: 'right', rank: 3, half: [3.4, 5.6] },
  { id: 'west-boat', x: boats[1].x, z: boats[1].z, kind: 'boat', name: 'Fishing boat', from: 2.2, named: 3, side: 'right', rank: 3 },
  { id: 'west-racks', x: racks[1].x, z: racks[1].z, kind: 'fish', name: 'Finn’s racks', from: 1.8, named: 2.2, side: 'left', rank: 1 },
  { id: 'west-fold', x: fold.x, z: fold.z, kind: 'plain', name: 'Sheepfold', from: 1.6, side: 'left', rank: 3, half: [fold.r, fold.r] },
  { id: 'west-logs', x: logs[0].x, z: logs[0].z, kind: 'logs', name: 'Driftwood', from: 1.4, named: 2, side: 'below', rank: 3 },
  { id: 'west-vein', x: vein.x, z: vein.z, kind: 'stone', name: 'Clear vein', from: 1.6, named: 2, side: 'left', rank: 2 },
  { id: 'west-beacon', x: places.beacon.x, z: places.beacon.z, kind: 'beacon', name: 'Beacon', from: 0.5, named: 0.9, side: 'right' },
]
const names: readonly Name[] = [
  { text: 'Foss Bay', x: 20, z: 108, kind: 'sea', size: 24, from: 0.3, to: 4, spread: 0.24 },
  { text: 'The Black Strand', x: -112, z: 50, kind: 'land', size: 14, from: 1.4, to: 6, spread: 0.1 },
  { text: 'Burnt Waves', x: -260, z: -120, kind: 'land', size: 17, from: 0.4, to: 3, angle: -0.16, spread: 0.24 },
  { text: 'High Plain', x: 30, z: -424, kind: 'land', size: 17, from: 0.4, to: 3, spread: 0.24 },
  { text: 'Birchlee', x: 124, z: -112, kind: 'land', size: 15, from: 0.6, to: 4, spread: 0.18 },
  { text: 'Swan Water', x: lake.x, z: lake.z, kind: 'water', size: 15, from: 0.5, to: 6 },
  { text: 'Foss River', x: river(-70) + 10, z: -70, kind: 'water', size: 14, from: 1.2, to: 9, angle: Math.PI / 2 },
]

export function westreach(): Country {
  return {
    id: 'westreach',
    name: 'Westreach',
    bounds: { x0: bounds.x0 - 60, z0: bounds.z0 - 40, x1: bounds.x1 + 60, z1: bounds.z1 + 70 },
    treeline: 110,
    snowline: 150,
    height: (x, z) => {
      for (const s of stacks) if (Math.hypot(x - s.x, z - s.z) < s.r) return s.h
      return height(x, z)
    },
    cover: (x, z, y) => kinds[coverAt(x, z, y)],
    *trees({ x0, z0, x1, z1 }) {
      for (let i = Math.floor(x0 / span); i <= Math.floor(x1 / span); i++)
        for (let j = Math.floor(z0 / span); j <= Math.floor(z1 / span); j++)
          for (const t of growth(i, j).trees) if (t.x > x0 && t.x < x1 && t.z > z0 && t.z < z1) yield { x: t.x, z: t.z, size: t.size, broad: true } satisfies MapTree
    },
    streams: [{ points: Array.from({ length: Math.round((mouth - outlet) / 4) + 1 }, (_, i) => outlet + i * 4).map((z) => [river(z), z, riverHalf(z) * 2] as const) }],
    lakes: [lake, ...springs.map((s) => ({ x: s.x, z: s.z, reach: s.r + 1.5, level: s.level }))],
    ways: Object.entries(ways).map(([id, points]) => ({ kind: id === 'shore' ? 'lane' as const : 'path' as const, points })),
    roofs: houses.map(({ x, z, w, d, yaw }) => ({ x, z, w, d, yaw, finish: 'turf' as const })),
    fields: [],
    decks: [
      { from: [jetty.x, jetty.north], to: [jetty.x, jetty.south], width: jetty.width },
      { from: [bridge.x - bridge.run.x * bridge.long / 2, bridge.z - bridge.run.z * bridge.long / 2], to: [bridge.x + bridge.run.x * bridge.long / 2, bridge.z + bridge.run.z * bridge.long / 2], width: bridge.wide },
    ],
    signs,
    names,
    passages: [],
  }
}

export const westreachPage: Page = {
  country: westreach,
  home: { name: 'Fossavik', area: { x0: -78, z0: -32, x1: 60, z1: 84 } },
  lived: { x0: -420, z0: -500, x1: 420, z1: 190 },
}
