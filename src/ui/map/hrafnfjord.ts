// Hrafnfjord as the map knows it, gathered from the modules that build it.
// The names of fells and waters are working names, like the settlements'.
import { fishingGround, mooring } from '../../seafaring/fishing.ts'
import { eastPier } from '../../seafaring/crossing-layout.ts'
import { ferryPose } from '../../seafaring/fjord-crossing.ts'
import { creek, hut, n, radius, smooth, trail, type Land } from '../../world/cove.ts'
import { broadleaf, habitat, spring } from '../../world/ecology.ts'
import { hall, hallBridge, hallLane } from '../../world/hall-layout.ts'
import { barleyPlot, house, shed } from '../../world/homestead-layout.ts'
import { dock, houses, iron, roads, seaLane, sites as stops, vik } from '../../world/hrafnfjord.ts'
import { camp } from '../../world/hunt-camp.ts'
import { dwellings, fields, forge, lanes } from '../../world/ravnhavn-layout.ts'
import { limit, sample, span, tileGrowth } from '../../world/region.ts'
import { archeryRange, coastPath, fallsLedge, fallsSpur, mound, oldArch, rangePath } from '../../world/routes.ts'
import { sites } from '../../world/sites.ts'
import { cover, type Country, type MapTree, type Name, type Point, type Sign } from './country.ts'

/** The far side of the fjord, which stands on the skyline but cannot be
 * reached (world/mountains.ts): how high it rises here, or −8 in the water. */
export function farShore(x: number, z: number) {
  const inland = -392 - z + 46 * n(x * 0.006, 3.1) + 19 * n(x * 0.021, 7.7)
  if (inland <= 0) return Math.max(-8, inland * 0.24)
  const fold = 1 - Math.abs(n(x * 0.0052, z * 0.0061 + 40))
  return Math.min(inland * 0.62, 40 + inland * 0.3) + smooth(inland / 170) * (150 * fold ** 3 + 16 * n(x * 0.03, z * 0.03))
}

const range = (from: number, to: number, step: number) =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step)

/** Places in and round Ravnhavn. */
const village: readonly Sign[] = [
  { id: 'skiff', x: mooring.x, z: mooring.z, kind: 'boat', name: 'Skiff', from: 3, named: 4.4, side: 'left', rank: 3 },
  { id: 'pier', x: 0, z: -5.6, kind: 'plain', name: 'Pier', from: 2.2, named: 2.6, side: 'right', rank: 1, half: [1.3, 0] },
  { id: 'cod', x: fishingGround.x, z: fishingGround.z, kind: 'fish', name: 'Cod grounds', from: 1.6, named: 2, side: 'left', rank: 3 },
  { id: 'boatyard', x: 4.85, z: 5.5, kind: 'plain', name: 'Boatyard', from: 2.6, named: 3, side: 'right', half: [1.4, 2] },
  { id: 'smithy', x: forge.x, z: forge.z, kind: 'plain', name: 'Smithy', from: 2.6, named: 3, side: 'left', rank: 1, half: [forge.w / 2, forge.d / 2] },
  { id: 'market', x: 3.6, z: 14, kind: 'plain', name: 'Market', from: 2.6, named: 3, side: 'below', rank: 1, half: [2, 1.6] },
  { id: 'gathering', x: -1.6, z: 20.2, kind: 'stone', name: 'Gathering place', from: 2.6, named: 3.4, side: 'left', rank: 3 },
  { id: 'longhouse', x: hall.x, z: hall.z, kind: 'plain', name: 'Longhouse', from: 1.5, named: 1.6, side: 'below', rank: 1, half: [hall.w / 2, hall.d / 2] },
  { id: 'archery', x: archeryRange.target.x, z: archeryRange.target.z, kind: 'target', name: 'Archery range', from: 2.6, named: 3, side: 'right', rank: 3 },
  { id: 'farm', x: -10.4, z: 46, kind: 'plain', name: 'Sigrid’s farm', from: 2, named: 2.4, side: 'left', rank: 1, half: [3.4, 2.6] },
  { id: 'mound', x: mound.x, z: mound.z, kind: 'mound', name: 'Burial mound', from: 0.9, named: 1.1, side: 'right' },
  { id: 'camp', x: camp.smoke.x, z: camp.smoke.z + 4, kind: 'camp', name: 'Hunting camp', from: 1.4, named: 1.8, side: 'left' },
  { id: 'east-landing', x: eastPier.x, z: eastPier.south, kind: 'boat', name: 'East Landing', from: 1.8, named: 2, side: 'above' },
  { id: 'falls', x: fallsLedge.x, z: fallsLedge.z, kind: 'falls', name: 'Falls ledge', from: 0.45, named: 0.55, side: 'right', rank: 1 },
  { id: 'upper-falls', x: creek(296), z: 296, kind: 'falls', name: 'Upper falls', from: 0.9, named: 1.2, side: 'right', rank: 3 },
  { id: 'spring', x: creek(spring), z: spring, kind: 'spring', name: 'Spring', from: 0.8, named: 1, side: 'right', rank: 3 },
  { id: 'arch', x: oldArch.x, z: oldArch.z, kind: 'ruin', name: 'Old arch', from: 1.4, named: 1.6, side: 'left' },
]
/** What stands where in the two far settlements (world/fjord-outposts.ts). */
const abroad: readonly Sign[] = ([
  ['vik-market', vik.x + 5, vik.z - 5, 'plain', 'Salt and wool', 'right'],
  ['vik-fish', vik.x - 4, vik.z + 4, 'plain', 'Fish stall', 'left'],
  ['vik-racks', vik.x - 9, 7, 'rack', 'Drying racks', 'above'],
  ['vik-boat', 1174, 7, 'boat', 'Boat on the stocks', 'right'],
  ['vik-landing', vik.x, dock.z - dock.d / 2, 'plain', 'Landing', 'right'],
  ['iron-forge', iron.x - 6, iron.z + 1, 'plain', 'Bloom smithy', 'left'],
  ['iron-store', iron.x + 6, iron.z + 1, 'plain', 'Provisions', 'right'],
  ['iron-saw', iron.x - 4.7, iron.z - 10, 'logs', 'Saw pit', 'left'],
  ['iron-mine', iron.x, iron.z + 22, 'mine', 'The mine', 'below'],
] as const).map(([id, x, z, kind, name, side]) => ({ id, x, z, kind, name, side, from: 2.4, named: 3, rank: kind === 'plain' ? 1 : 2 }))
const towns: readonly Sign[] = [
  { id: 'ravnhavn', x: 0, z: 8, kind: 'town', name: 'Ravnhavn', from: 0, to: 2.6, side: 'left', stop: true },
  { id: 'vikstrand', x: vik.x, z: vik.z, kind: 'town', name: vik.name, from: 0, to: 2.6, side: 'right', stop: true },
  { id: 'ironwood', x: iron.x, z: iron.z, kind: 'town', name: iron.name, from: 0, to: 2.6, side: 'right', stop: true },
]
const wayside: readonly Sign[] = stops.map((s) => ({
  id: s.id, x: s.x, z: s.z, kind: s.kind, name: s.name, from: 0.3, named: 0.5, side: 'right' as const, stop: true,
}))

const top = (text: string, x: number, z: number, size = 15): Name => ({ text, x, z, kind: 'top', size, from: 0.32, to: 3 })
const names: readonly Name[] = [
  { text: 'Hrafnfjord', x: 540, z: -196, kind: 'sea', size: 40, from: 0.16, to: 1.5, spread: 0.42 },
  { text: 'Hrafnfjord', x: 62, z: -84, kind: 'sea', size: 34, from: 1.5, to: 5, spread: 0.36 },
  { text: 'The north shore', x: 420, z: -560, kind: 'land', size: 22, from: 0.16, to: 1.4, spread: 0.2 },
  { text: 'Long Dale', x: 0, z: 860, kind: 'land', size: 20, from: 0.2, to: 1.8, angle: Math.PI / 2, spread: 0.3 },
  { text: 'The Saddle', x: -330, z: 538, kind: 'land', size: 17, from: 0.28, to: 1.8, spread: 0.18 },
  { text: 'High Road', x: 640, z: 352, kind: 'land', size: 14, from: 0.4, to: 1.6, angle: 0.1, spread: 0.12 },
  { text: 'Salt Shore', x: 760, z: 78, kind: 'land', size: 19, from: 0.24, to: 1.8, spread: 0.26 },
  { text: 'Seal Strand', x: -620, z: 92, kind: 'land', size: 19, from: 0.24, to: 1.8, spread: 0.26 },
  { text: 'The Back Fells', x: 1280, z: 1240, kind: 'land', size: 24, from: 0.16, to: 1.2, angle: -0.3, spread: 0.34 },
  { text: 'Westmark Fells', x: -900, z: 1080, kind: 'land', size: 24, from: 0.16, to: 1.2, angle: 0.18, spread: 0.34 },
  { text: 'Raven River', x: creek(150) + 9, z: 150, kind: 'water', size: 15, from: 0.7, to: 12, angle: Math.PI / 2 },
  { text: 'Raven River', x: creek(54) + 4.5, z: 54, kind: 'water', size: 15, from: 3.4, to: 12, angle: Math.PI / 2 },
  { text: 'Pier Cove', x: -17, z: -4, kind: 'water', size: 15, from: 3.4, to: 12 },
  top('High Fell', 888, 864, 17), top('Ironback', 664, 896), top('Raven Horn', 624, 648), top('Widow’s Fell', 472, 416),
  top('Shepherd’s Horn', 720, 280), top('Kettle Fell', 568, 288), top('Pine Fell', 464, 720), top('Black Fell', 440, 920),
  top('Oar Fell', 224, 400), top('Wolf Fell', 168, 608), top('Bell Fell', 960, 392), top('Sledge Hill', 680, 1104),
  top('Falls Hill', 112, 248), top('The Watcher', 1256, 832, 17), top('Grey Mane', -296, 808), top('Old Man', -352, 328),
  top('Beacon Hill', 136, 92),
]

const box = <T extends { x: number; z: number; w: number; d: number }>({ x, z, w, d }: T) => ({ x, z, w, d, yaw: 0 })

export function hrafnfjord(land: Pick<Land, 'trees'>): Country {
  return {
    id: 'hrafnfjord',
    name: 'Hrafnfjord',
    bounds: { x0: -limit, z0: -900, x1: limit, z1: limit },
    treeline: 103,
    snowline: 172,
    height: (x, z) => (z < -200 ? Math.max(sample(x, z), farShore(x, z)) : sample(x, z)),
    cover(x, z, y) {
      if (z < -200) return y > 88 ? cover.open : n(x * 0.02, z * 0.02) > -0.2 ? cover.spruce : cover.open
      const cove = Math.max(Math.abs(x), Math.abs(z)) < radius
      // The same rules that plant the wood (world/cove.ts, world/region.ts).
      const wooded = cove
        ? Math.abs(x) < 145 && z > -82 && z < 146 && y > 0.74 && n(x * 0.047, z * 0.04) >= -0.3 &&
          Math.hypot(x + 1, z - 23) > 14 && Math.hypot(x + 22, z - 39) > 13 && Math.abs(x - trail(z)) > 2 && Math.abs(x - creek(z)) > 1.9
        : y > 0.6 && y < 103 && n(x * 0.041, z * 0.041) > -0.28
      if (!cove && habitat(x, z, y) === 'marsh') return wooded ? cover.birch : cover.marsh
      if (wooded) return !cove && broadleaf(x, z, y) ? cover.birch : cover.spruce
      return y < 0.75 ? cover.sand : cover.open
    },
    *trees({ x0, z0, x1, z1 }) {
      const inside = (t: { x: number; z: number }) => t.x > x0 && t.x < x1 && t.z > z0 && t.z < z1
      const tree = (t: { x: number; z: number; size: number }, broad: boolean): MapTree => ({ x: t.x, z: t.z, size: t.size, broad })
      for (const t of land.trees) if (inside(t)) yield tree(t, false)
      for (let i = Math.floor(x0 / span); i <= Math.floor(x1 / span); i++)
        for (let j = Math.floor(z0 / span); j <= Math.floor(z1 / span); j++) {
          if ((i >= -3 && i < 3 && j >= -3 && j < 3) || Math.abs(i + 0.5) * span > limit || Math.abs(j + 0.5) * span > limit) continue
          for (const t of tileGrowth(i + ',' + j).trees) if (inside(t)) yield tree(t, broadleaf(t.x, t.z, t.y))
        }
    },
    streams: [{ points: range(-2, spring, 4).reverse().map((z) => [creek(z), z, 2.9 - 1.5 * Math.max(0, z / spring)] as const) }],
    lakes: [],
    ways: [
      { kind: 'lane', points: range(4, 380, 4).map((z) => [trail(z), z] as const) },
      { kind: 'path', points: range(446, limit, 6).map((z) => [trail(z), z] as const) },
      ...roads.map((nodes) => ({ kind: 'road' as const, points: nodes.map(([x, z]) => [x, z] as const) })),
      ...lanes.map((points) => ({ kind: 'lane' as const, points })),
      { kind: 'lane', points: hallLane },
      { kind: 'path', points: coastPath },
      { kind: 'path', points: rangePath },
      { kind: 'path', points: fallsSpur },
    ],
    roofs: [
      ...dwellings.map((d) => ({ ...box(d), finish: d.style })),
      { ...box(hall), finish: 'shingle' },
      { x: hut.x, z: hut.z, w: 5.4, d: 6, yaw: 0, finish: 'turf' },
      { ...box(forge), finish: 'board' },
      { ...box(house), finish: 'turf' },
      { ...box(shed), finish: 'board' },
      ...sites.slice(1).map((s) => ({ ...box(s), finish: 'open' as const })),
      ...houses.map((h) => ({ ...box(h), yaw: h.yaw, finish: h.style === 'log' ? ('turf' as const) : ('shingle' as const) })),
    ],
    fields: [...fields, barleyPlot],
    decks: [
      { from: [0, 4], to: [0, -6.2], width: 2.6 },
      { from: [eastPier.x, eastPier.north], to: [eastPier.x, eastPier.south], width: eastPier.width },
      { from: [dock.x, dock.z + dock.d / 2], to: [dock.x, dock.z - dock.d / 2], width: dock.w },
      { from: [hallBridge.x - hallBridge.w / 2, hallBridge.z], to: [hallBridge.x + hallBridge.w / 2, hallBridge.z], width: hallBridge.d },
    ],
    signs: [...towns, ...wayside, ...village, ...abroad],
    names,
    passages: [
      Array.from({ length: 25 }, (_, i): Point => {
        const { x, z } = ferryPose(i / 24)
        return [x, z]
      }),
      seaLane,
    ],
  }
}
