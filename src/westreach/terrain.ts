// Draws the ground of Westreach: squares of 96 metres, full detail round the
// traveller and coarser farther off, with a skirt round each that hides the
// seams between them.
import * as T from 'three'
import { n, smooth } from '../world/cove.ts'
import { project, surface } from '../world/grain.ts'
import { cragFrom } from '../world/soil.ts'
import { exposed } from '../world/weather.ts'
import { area, cell, type Ground } from './ground.ts'
import { cover, wayDistance, type Cover } from './land.ts'

const side = 64, row = side + 1, wide = side * cell
/** Steps between the points drawn, and the distance each serves to. */
const levels = [[1, 70], [2, 190], [4, 420], [8, Infinity]] as const

const colour = (hex: number) => new T.Color(hex)
// Few blades are drawn far off, so the ground itself has the colour of what
// grows on it.
const tints: Record<Cover, T.Color> = {
  sand: colour(0x2f2d2f), field: colour(0x4c6426), heath: colour(0x55562c), moss: colour(0x626a30), birch: colour(0x485a28),
  marsh: colour(0x46532a), rock: colour(0x4c4a4c), sinter: colour(0xa79e8c),
}
const ling = colour(0x4a3630), straw = colour(0x7d6f3c)
/** How much ling stains the ground, and how readily the grass withers. */
const stains: Partial<Record<Cover, readonly [ling: number, straw: number]>> = {
  field: [0, 0.3], heath: [0.62, 0.4], moss: [0.2, 0.2], birch: [0.2, 0.25], marsh: [0.3, 0.4],
}
const basalt = colour(0x4a484a), trodden = colour(0x57493c), wet = colour(0x1c1b1d), shingle = colour(0x5c5852)

/** The colour of the ground at a spot. */
export function tint(x: number, z: number, y: number, up: number, into: T.Color) {
  const kind = cover(x, z, y)
  into.copy(tints[kind])
  const stain = stains[kind]
  if (stain) {
    // The patches the tufts stand in (lawn in greens.ts).
    into.lerp(straw, stain[1] * smooth(0.25 + 1.2 * n(x * 0.11, z * 0.13)))
    into.lerp(ling, stain[0] * smooth(0.25 + 1.2 * n(x * 0.05, z * 0.05 + 8) + 0.3 * n(x * 0.2, z * 0.2)))
  }
  if (kind === 'moss') into.lerp(basalt, 0.55 * smooth(0.5 + Math.sin(x * 0.9 + 2 * Math.sin(z * 0.37)) * Math.cos(z * 0.8) * 0.6 - 0.35 * (up - 0.9) * 10))
  // Loose stone lies over the sand where the grass begins.
  if (kind === 'sand') {
    // The tides have left it in bands along the shore.
    const bands = Math.sin(y * 7.5 + 2.6 * n(x * 0.05, z * 0.05)) * 0.5 + 0.5
    into.lerp(shingle, smooth(0.62 * smooth((y - 1.1) / 1.2) + 0.55 * bands * smooth((y - 0.5) / 0.5) + 0.7 * n(x * 0.16, z * 0.2) - 0.1)).lerp(wet, smooth((0.6 - y) / 0.6))
  }
  into.lerp(basalt, smooth((0.93 - up) / 0.3))
  const way = wayDistance(x, z)
  if (way < 2.2 && kind !== 'sand') into.lerp(trodden, 0.85 * (1 - smooth((way - 0.45) / 1.1)))
  return into
}

/** Grid points, a skirt of as many again round the edge, and the triangles
 * of every level, each a list of its own over the same points. */
function topology(step: number) {
  const index: number[] = []
  for (let j = 0; j < side; j += step)
    for (let i = 0; i < side; i += step) {
      const a = j * row + i, b = a + step * row
      index.push(a, b, a + step, a + step, b, b + step)
    }
  const rim = [(i: number) => i, (i: number) => (row - 1 - i) * row, (i: number) => row * row - 1 - i, (i: number) => i * row + side]
  rim.forEach((at, e) => {
    for (let i = 0; i < side; i += step) {
      const a = at(e === 1 || e === 3 ? side - i : i), b = at(e === 1 || e === 3 ? side - i - step : i + step), c = row * row + e * row + i, d = c + step
      index.push(a, b, c, b, d, c, a, c, b, b, c, d)
    }
  })
  return { index, rim }
}
const kinds = levels.map(([step]) => topology(step))

export function terrain(ground: Ground) {
  const material = (['plain', 'crag'] as const).map((kind) => {
    const made = new T.MeshStandardMaterial({ ...surface('earth'), vertexColors: true, roughness: 0.95 })
    exposed(made, { terrain: kind })
    // Grass and heath lie open to a low sun here. They do not shine as bare
    // soil would (wet sand, pools and rock keep their gloss), and farther off
    // the grain of the soil is gone, or its pattern would show in the light.
    const soil = made.onBeforeCompile
    made.onBeforeCompile = (shader, renderer) => {
      soil.call(made, shader, renderer)
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `vec3 even = normal;
 #include <normal_fragment_maps>
 normal = normalize(mix(normal,even,smoothstep(9.,38.,length(vViewPosition))));`).replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
 float shine = mix(.18,1.,max(pools,max(shore,${kind === 'crag' ? 'crag' : '0.'})));
 material.specularColor *= shine;
 material.specularF90 *= shine;`)
    }
    made.customProgramCacheKey = () => 'westreach-soil:' + kind
    return made
  })
  const root = new T.Group()
  root.name = 'westreach:ground'
  const pieces: { mesh: T.Mesh; x: number; z: number; ranges: { start: number; count: number; crag: number }[]; level: number }[] = []

  function piece(pi: number, pj: number) {
    const { cols, rows, x0, z0 } = area, y = ground.y, total = row * row + 4 * row
    const position = new Float32Array(total * 3), normal = new Float32Array(total * 3), color = new Float32Array(total * 3)
    const up = new T.Vector3(), tone = new T.Color()
    let top = -Infinity
    for (let j = 0; j < row; j++)
      for (let i = 0; i < row; i++) {
        const ci = Math.min(cols - 1, pi * side + i), cj = Math.min(rows - 1, pj * side + j), k = cj * cols + ci, at = (j * row + i) * 3
        const x = x0 + ci * cell, z = z0 + cj * cell, h = y[k]!
        top = Math.max(top, h)
        position.set([x, h, z], at)
        up.set((y[ci ? k - 1 : k]! - y[ci < cols - 1 ? k + 1 : k]!), 2 * cell, y[cj ? k - cols : k]! - y[cj < rows - 1 ? k + cols : k]!).normalize().toArray(normal, at)
        if (h > -4) tint(x, z, h, up.y, tone).multiplyScalar(0.9 + 0.22 * n(x * 0.19, z * 0.19)).toArray(color, at)
      }
    // Deep water all over: nothing to see.
    if (top < -5) return
    kinds[0]!.rim.forEach((from, e) => {
      for (let i = 0; i < row; i++) {
        const a = from(e === 1 || e === 3 ? side - i : i) * 3, b = (row * row + e * row + i) * 3
        for (const array of [position, normal, color]) array.copyWithin(b, a, a + 3)
        position[b + 1]! -= 5
      }
    })
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(position, 3))
    geometry.setAttribute('normal', new T.BufferAttribute(normal, 3))
    geometry.setAttribute('color', new T.BufferAttribute(color, 3))
    geometry.setAttribute('cartLane', new T.BufferAttribute(new Float32Array(total * 3).fill(9).map((v, i) => (i % 3 === 2 ? 0 : v)), 3))
    project(geometry)
    // Bare rock is drawn with a shader of its own, so each level is sorted.
    const list: number[] = [], ranges: { start: number; count: number; crag: number }[] = []
    for (const { index } of kinds) {
      const plain: number[] = [], crag: number[] = []
      for (let t = 0; t < index.length; t += 3) {
        const [a, b, c] = [index[t]!, index[t + 1]!, index[t + 2]!]
        ;(Math.min(normal[a * 3 + 1]!, normal[b * 3 + 1]!, normal[c * 3 + 1]!) < cragFrom ? crag : plain).push(a, b, c)
      }
      ranges.push({ start: list.length, count: plain.length, crag: crag.length })
      for (const i of plain) list.push(i)
      for (const i of crag) list.push(i)
    }
    geometry.setIndex(new T.BufferAttribute(Uint16Array.from(list), 1))
    geometry.computeBoundingSphere()
    const mesh = new T.Mesh(geometry, material)
    mesh.receiveShadow = true
    mesh.renderOrder = 2
    root.add(mesh)
    pieces.push({ mesh, x: x0 + (pi + 0.5) * wide, z: z0 + (pj + 0.5) * wide, ranges, level: -1 })
  }
  return {
    root,
    /** Makes the pieces, one at a time. */
    *build() {
      for (let j = 0; j * side < area.rows - 1; j++)
        for (let i = 0; i * side < area.cols - 1; i++) {
          piece(i, j)
          yield
        }
    },
    update(x: number, z: number, detail = 1) {
      for (const p of pieces) {
        const d = Math.hypot(Math.max(0, Math.abs(x - p.x) - wide / 2), Math.max(0, Math.abs(z - p.z) - wide / 2))
        const level = levels.findIndex(([, to]) => d < to * detail), next = level < 0 ? levels.length - 1 : level
        if (next === p.level) continue
        p.level = next
        const { start, count, crag } = p.ranges[next]!, g = p.mesh.geometry
        g.clearGroups()
        if (count) g.addGroup(start, count, 0)
        if (crag) g.addGroup(start + count, crag, 1)
      }
    },
    dispose() {
      for (const { mesh } of pieces) mesh.geometry.dispose()
      for (const m of material) m.dispose()
    },
  }
}
