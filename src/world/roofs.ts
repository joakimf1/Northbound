// The rooms a traveller can walk into. No rain or snow falls in them, and
// what stands under their roofs stays dry and bare.
import { hall } from './hall-layout.ts'
import { house } from './homestead-layout.ts'
import { iron } from './hrafnfjord.ts'
import { forge } from './ravnhavn-layout.ts'

/** Every ridge runs along x. */
interface Roof {
  west: number
  east: number
  south: number
  north: number
  /** Height of the walls, and of the ridge above them. */
  eaves: number
  rise: number
  /** The side without a wall, where the weather drives in. */
  open?: 'east' | 'south'
}

const over = ({ x, z, w, d }: { x: number; z: number; w: number; d: number }) =>
  ({ west: x - w / 2, east: x + w / 2, south: z - d / 2, north: z + d / 2 })

export const roofs: readonly Roof[] = [
  // Its uppermost logs reach a little way in between the rafters.
  { ...over(house), eaves: house.grade + house.h + 0.07, rise: house.d * 0.36 },
  { ...over(hall), eaves: hall.floor + hall.eaves, rise: hall.h - hall.eaves },
  // The smithy's posts stand on ground levelled to 2.16 (cove.ts).
  { west: forge.x - 2.08, east: forge.x + 2.3, south: forge.z - 1.89, north: forge.z + 1.89, eaves: 4.76, rise: 1.25, open: 'east' },
  // The adit (mine.ts), its broken rock included.
  { west: iron.x - 2.1, east: iron.x + 2.1, south: iron.z + 17.1, north: iron.z + 28.6, eaves: iron.y + 3.5, rise: 0, open: 'south' },
]

/** The weather stops within a log's outer half, but drives in at an open side. */
const wall = 0.06, porch = 1.1

/** The sides of a roof as [sign, axis, where all the weather comes, reach]. */
const sides = (r: Roof): [number, 'x' | 'z', number, number][] => [
  [-1, 'x', r.west - wall, wall],
  r.open === 'east' ? [1, 'x', r.east, porch] : [1, 'x', r.east + wall, wall],
  r.open === 'south' ? [-1, 'z', r.south, porch] : [-1, 'z', r.south - wall, wall],
  [1, 'z', r.north + wall, wall],
]

/** Whether a drop would have met a roof before it came to this spot. */
export function sheltered(x: number, y: number, z: number, among = roofs) {
  return among.some((r) =>
    x > r.west && x < r.east && z > r.south && z < r.north &&
    y < r.eaves + r.rise * (1 - Math.abs(z - (r.south + r.north) / 2) / ((r.north - r.south) / 2)))
}

/** The roofs that the rain round a traveller may meet. */
export const roofsNear = (x: number, z: number, reach = 12) =>
  roofs.filter((r) => x > r.west - reach && x < r.east + reach && z > r.south - reach && z < r.north + reach)

const n = (x: number) => (x < 0 ? `(${x.toFixed(3)})` : x.toFixed(3))

/** GLSL: how much of the weather comes to `p`, 0 well inside a room. */
export const underSkyShader = `
 float underSky(vec3 p){
   float open = 1.;
   ${roofs.map((r) => {
     const middle = (r.south + r.north) / 2, half = (r.north - r.south) / 2
     const edges = sides(r).map(([sign, axis, at, reach]) =>
       `${sign < 0 ? `(${n(at)}-p.${axis})` : `(p.${axis}-${n(at)})`}*${n(1 / reach)}`)
     return `open = min(open,1.+max(max(max(${edges[0]},${edges[1]}),max(${edges[2]},${edges[3]})),
     (p.y-${n(r.eaves)}-${n(r.rise)}*(1.-abs(p.z-${n(middle)})*${n(1 / half)}))*20.));`
   }).join('\n   ')}
   return smoothstep(0.,1.,open);
 }
`
