// What Westreach sounds like and what lies underfoot, where one stands. Pure;
// the beds themselves are those of home (places-sound.ts, steps.ts).
import type { footing } from '../character/steps.ts'
import type { Mix } from '../world/soundscape.ts'
import { boards, common, jetty } from './fossavik.ts'
import { cover, falls, height, places, river, riverHalf, mouth, outlet, shore, wayDistance } from './land.ts'
import { anvil } from './spots.ts'

const ease = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const reach = (d: number, near: number, far: number) => (d >= far ? 0 : (1 / (1 + (d / near) ** 1.8)) * (1 - ease(d, far * 0.6, far)))

/** Where the sounds come from, by the names they have at home. */
export const sources = {
  falls: { x: falls.x, z: falls.z + 4 }, hearth: common, market: common, forge: anvil, harbour: places.jetty, quay: places.jetty, furnace: anvil,
} as const

export function soundsOf(x: number, y: number, z: number, hour: number): Mix {
  const to = (s: { x: number; z: number }) => Math.hypot(x - s.x, z - s.z)
  const daylight = ease(hour, 4.8, 7) * (1 - ease(hour, 20, 22)), harbour = reach(Math.hypot(Math.max(0, Math.abs(x - jetty.x) - 2), Math.max(0, 54 - z)), 18, 80)
  return {
    falls: reach(to(sources.falls), 38, 300),
    fire: (hour > 20 || hour < 6 ? 0.8 : 0.25) * reach(to(common), 4, 20),
    murmur: 0,
    forge: reach(to(anvil), 13, 70) * (hour > 8 && hour < 17 ? 1 : 0),
    harbour,
    forest: 0,
    gulls: daylight * Math.max(harbour, reach(to(places.cliffs), 34, 130), 0.5 * reach(to(places.columns), 30, 110)),
    heights: ease(y, 18, 52),
    inside: 0,
  }
}
/** How near the breakers are, 0–1. */
export const surfAt = (x: number, z: number) => 1 - ease(shore(x) - z, 8, 46)

export function underfoot(x: number, z: number, wet: number, snow: boolean): ReturnType<typeof footing> {
  if (boards(x, z) !== undefined) return 'wood'
  if (snow) return 'snow'
  if (z > outlet && z < mouth && Math.abs(x - river(z)) < riverHalf(z) + 1) return 'stone'
  const kind = cover(x, z, height(x, z))
  if (kind === 'sand') return 'gravel'
  if (kind === 'rock' || kind === 'moss' || kind === 'sinter') return 'stone'
  if (wet > 0.21) return 'mud'
  return wayDistance(x, z) < 1.4 ? 'gravel' : 'soil'
}
/** What the land is called where one stands. */
export function nameOf(x: number, z: number) {
  const spots = [
    { name: 'Fossavik', x: -26, z: 24, r: 78 }, { name: 'The Foss', x: falls.x, z: falls.z, r: 62 }, { name: 'Warm springs', ...places.spring, r: 26 },
    { name: 'Swan Water', ...places.lake, r: 60 }, { name: 'Auk cliffs', ...places.cliffs, r: 42 }, { name: 'Beacon hill', ...places.beacon, r: 34 },
    { name: 'Burnt Waves', ...places.lava, r: 90 },
  ]
  return spots.find((s) => Math.hypot(x - s.x, z - s.z) < s.r)?.name ?? (z < -250 ? 'High Plain' : 'Westreach')
}
