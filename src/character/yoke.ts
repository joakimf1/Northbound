// What a cloak has over his shoulders, with the cloth under it. The long part
// of it hangs from there (cloak-fall.ts).
import { BufferAttribute, Float32BufferAttribute, MathUtils, Uint16BufferAttribute, type BufferGeometry } from 'three'
import type { Weights } from './outside.ts'
import { cube, points, weightsAt, type Place } from './points.ts'
import { between, heaviest } from './straps.ts'

/** What the cloth of a cloak needs to know of it (cloaks.ts): its picture is how far it is from the hem, and along that. */
export function hemmed(geometry: BufferGeometry) {
  const { position, uv } = geometry.attributes, sewn = new Float32Array(position!.count * 4), made = sewn.slice()
  for (let i = 0; i < position!.count; i++) {
    sewn.set([uv!.getX(i) / 10, uv!.getY(i) * 2.5, 1, 0], i * 4)
    made.set([position!.getX(i), position!.getY(i), position!.getZ(i), 0], i * 4)
  }
  geometry.setAttribute('sewn', new BufferAttribute(sewn, 4))
  geometry.setAttribute('made', new BufferAttribute(made, 4))
}

/** Metres from the yoke within which cloth moves as that does, and beyond which it does not. */
const within = 0.025, without = 0.09, step = 0.014
/** Makes the `cloth` under a yoke follow the same bones, so that it does not come out through that when he moves his arms. */
export function follow(cloth: BufferGeometry, yoke: BufferGeometry) {
  const { position, skinIndex, skinWeight } = cloth.attributes, over: number[] = [], places: Place[] = [], seen = new Set<number>()
  if (!position || !skinIndex || !skinWeight) return
  let low = Infinity
  points(yoke, step, (x, y, z, place) => {
    const key = cube(x, y, z, step)
    if (seen.has(key)) return
    seen.add(key)
    over.push(x, y, z)
    places.push(place)
    low = Math.min(low, y)
  })
  const at = Float32Array.from(over), known: (Weights | undefined)[] = []
  const joints = Array.from({ length: position.count * 4 }, (_, i) => skinIndex.getComponent(i >> 2, i & 3)), weights = Array.from(joints, (_, i) => skinWeight.getComponent(i >> 2, i & 3))
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    if (y < low - without) continue
    let nearest = without ** 2, there = -1
    for (let k = 0; k < at.length; k += 3) {
      const far = (at[k]! - x) ** 2 + (at[k + 1]! - y) ** 2 + (at[k + 2]! - z) ** 2
      if (far < nearest) { nearest = far; there = k / 3 }
    }
    if (there < 0) continue
    const own = new Map<number, number>()
    for (let n = i * 4; n < i * 4 + 4; n++) own.set(joints[n]!, (own.get(joints[n]!) ?? 0) + weights[n]!)
    const four = heaviest(between(own, (known[there] ??= weightsAt(yoke, places[there]!)), 1 - MathUtils.smoothstep(Math.sqrt(nearest), within, without)))
    for (let n = 0; n < 4; n++) [joints[i * 4 + n], weights[i * 4 + n]] = four[n] ?? [0, 0]
  }
  cloth.setAttribute('skinIndex', new Uint16BufferAttribute(joints, 4))
  cloth.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))
}
