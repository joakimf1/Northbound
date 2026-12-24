// What grows and lies about in Westreach: grass and heath, birches near and
// far, and loose stones.
import * as T from 'three'
import { stone } from '../world/fjord-forms.ts'
import { grove, type Outlook, type Species } from '../world/grove.ts'
import { nearby } from '../world/nearby.ts'
import { cardStride, treeCards } from '../world/tree-cards.ts'
import { turf, type Lawn, type Tuft } from '../world/turf.ts'
import { exposed } from '../world/weather.ts'
import { n, random, smooth } from '../world/cove.ts'
import type { Ground } from './ground.ts'
import { bounds, cover, growth, riverDistance, riverHalf, span, wayDistance, type Growth } from './land.ts'

const blades = 0, seeding = 1, herbs = 2, flowers = 3
const tones = {
  field: new T.Color(0x63734a), heath: new T.Color(0x7d7752), birch: new T.Color(0x667350), marsh: new T.Color(0x646b48), moss: new T.Color(0x7e7f58),
}
const straw = new T.Color(0xb0a368), ling = new T.Color(0x7a5a4e)

/** `built` tells where houses and yards stand. */
export function lawn(ground: Ground, built: (x: number, z: number) => boolean): Lawn {
  return {
    height: ground.at,
    tuft(x, z, y, up, r): Tuft | undefined {
      if (y < 0.9 || y > 125 || up < 0.72) return
      const kind = cover(x, z, y)
      if (kind === 'sand' || kind === 'rock' || kind === 'sinter') return
      if (riverDistance(x, z) < riverHalf(z) + 0.2 + 0.7 * r || wayDistance(x, z) < 0.6 + 0.55 * r || built(x, z)) return
      // A tuft is wider than the foot of a wall it would lean on.
      if (ground.up(x, z) < 0.72) return
      const lush = n(x * 0.07 + 11, z * 0.07), dry = n(x * 0.11, z * 0.13)
      const thin = { field: 0.03, heath: 0.04, birch: 0.06, marsh: 0.05, moss: 0.84 }[kind]
      if ((r * 7.31) % 1 < thin - 0.24 * lush) return
      const tone = tones[kind].clone().lerp(straw, 0.55 * smooth(0.3 + dry + 0.3 * (r - 0.5)))
      // Ling and crowberry stain the heath.
      if (kind === 'heath' && (r * 17.3) % 1 < 0.25 + 1.1 * n(x * 0.05, z * 0.05 + 8)) tone.lerp(ling, 0.6)
      tone.multiplyScalar(0.84 + 0.32 * ((r * 3.7) % 1))
      const pick = (r * 13.7) % 1, low = kind === 'heath' ? 0.76 : kind === 'moss' ? 0.55 : kind === 'field' ? 0.84 : kind === 'marsh' ? 1.12 : 0.95
      return {
        size: low * (0.62 + 0.42 * smooth(0.5 + lush) + 0.4 * ((r * 5.3) % 1)),
        kind: pick < (kind === 'field' ? 0.05 : 0.015) ? flowers : pick < (kind === 'heath' ? 0.36 : 0.28) ? herbs : pick < 0.42 + 0.4 * lush ? seeding : blades,
        tone,
      }
    },
  }
}

/** `species` are home's spruce and birch; only the birch grows here. */
export function greens(renderer: T.WebGLRenderer, species: readonly [Species, Species], ground: Ground, built: (x: number, z: number) => boolean) {
  const root = new T.Group()
  root.name = 'westreach:greens'
  const grass = turf(lawn(ground, built)), birches = grove(species[1])
  root.add(grass.group, birches.root)
  const tiles = new Map<string, { trees: Growth[]; rocks: Growth[] }>()
  /** What a tile holds, set on the ground as it is drawn. */
  const at = (i: number, j: number) => {
    const key = i + ',' + j
    let tile = tiles.get(key)
    if (!tile) {
      const { trees, rocks } = growth(i, j, ground.at)
      tile = { trees: trees.filter((t) => !built(t.x, t.z)), rocks: rocks.filter((t) => !built(t.x, t.z)) }
      tiles.set(key, tile)
    }
    return tile
  }
  const fields: ReturnType<typeof nearby>[] = []
  let cards: ReturnType<typeof treeCards> | undefined
  const rock = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })
  exposed(rock, { rock: true, damp: 0.1, wetRoughness: 0.4, poolLight: 0.1 })

  function* build() {
    const all = { trees: [] as Growth[], rocks: [] as Growth[] }
    for (let j = Math.floor((bounds.z0 - 70) / span); j <= Math.floor((bounds.z1 + 10) / span); j++)
      for (let i = Math.floor((bounds.x0 - 60) / span); i <= Math.floor((bounds.x1 + 60) / span); i++) {
        const { trees, rocks } = at(i, j)
        birches.add(i + ',' + j, trees)
        all.trees.push(...trees)
        all.rocks.push(...rocks)
        if (i % 3 === 0) yield
      }
    // Far trees are drawn as at home, out of a picture of both kinds.
    cards = treeCards(renderer, species, all.trees.length)
    const spots = new Float32Array(all.trees.length * cardStride)
    all.trees.forEach(({ x, y, z, size }, i) => spots.set([x, y - 0.2, z, size, 1], i * cardStride))
    cards.fill([spots])
    root.add(cards.mesh)
    yield
    // Pebbles along the tide line, thrown up in long heaps.
    const rng = random(5531), pebbles: Growth[] = []
    for (let k = 0; k < 5200; k++) {
      const x = -150 + 330 * rng(), z = 32 + 40 * rng(), y = ground.at(x, z)
      if (y > 0.05 && y < 2.9 && rng() < 0.25 + 0.6 * smooth(0.5 + 2 * n(x * 0.06, y * 0.9))) pebbles.push({ x, y, z, size: 0.035 + 0.13 * rng() ** 3 })
    }
    const spot = new T.Object3D(), tone = new T.Color()
    const scatter = (list: readonly Growth[], g: T.BufferGeometry, to: number, from: number, sink: number) => {
      // Grey below, moss and lichen on the crown.
      const p = g.attributes.position!, tint: number[] = [], grey = new T.Color(0x5f5d5f), moss = new T.Color(from || to > 30 ? 0x6b7046 : 0x5a585a)
      for (let i = 0; i < p.count; i++) tint.push(...tone.copy(grey).lerp(moss, smooth((p.getY(i) + 0.13 * Math.sin(8 * p.getX(i) + 4 * p.getZ(i)) - 0.3) / 0.5)).toArray())
      g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
      const mesh = new T.InstancedMesh(g, rock, list.length)
      list.forEach(({ x, y, z, size }, i) => {
        spot.position.set(x, y - size * sink, z)
        spot.rotation.set(0.35 * Math.sin(i * 1.7), i * 2.4, 0.3 * Math.cos(i * 2.9))
        spot.scale.set(size * (0.95 + 0.4 * Math.sin(i) ** 2), size * (0.62 + 0.3 * Math.cos(i * 1.3) ** 2), size)
        spot.updateMatrix()
        mesh.setMatrixAt(i, spot.matrix)
        mesh.setColorAt(i, tone.setScalar(0.78 + 0.42 * ((i * 0.618) % 1)))
      })
      mesh.castShadow = to > 30 && !from
      mesh.receiveShadow = true
      mesh.layers.set(1)
      root.add(mesh)
      fields.push(nearby(mesh, to, from))
    }
    for (let v = 0; v < 2; v++) {
      const some = all.rocks.filter((_, i) => i % 2 === v)
      scatter(some, stone(31 + v, true), 38, 0, 0.14)
      scatter(some, stone(31 + v), 230, 38, 0.14)
      scatter(pebbles.filter((_, i) => i % 2 === v), stone(61 + v, 2), 24, 0, 0.3)
    }
  }
  return {
    root, build, at,
    update(x: number, z: number, settings: { grass: number; trees: number }) {
      grass.update(x, z, settings.grass)
      cards?.viewer.set(x, z)
    },
    look(camera: T.PerspectiveCamera, x: number, z: number, trees: number, view: Outlook, turned: boolean) {
      birches.update(x, z, trees, view, turned)
      grass.look(camera.position.x, camera.position.z)
      for (const field of fields) field.update(x, z, view, turned)
    },
  }
}
