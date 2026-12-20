// Places worth walking to: the burial mound and ship setting on the eastern
// bluff above the fjord, and the ledge and cairn at the lip of the upland
// waterfall. Positions come from routes.ts; colliders are in motor.ts.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random, type Land } from './cove.ts'
import { stone as cairnStone } from './fjord-forms.ts'
import { project, surface } from './grain.ts'
import { exposed } from './weather.ts'
import { regionHeight } from './region.ts'
import {
  bautaStone,
  cairn,
  fallsLedge,
  shipStones,
  type Stone,
} from './routes.ts'

const rng = random(5150)

/** A weathered standing stone: a tapered, slightly bent slab. */
function standing(stone: Stone, ground: number) {
  const g = new T.BoxGeometry(stone.r * 2, stone.h, stone.r * 1.2, 2, 5, 2)
  const p = g.attributes.position!
  const lean = (rng() - 0.5) * 0.12,
    twist = rng() * Math.PI
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / stone.h + 0.5
    const taper = 1 - 0.35 * y
    const vein = 7.1*p.getX(i)+9.5*p.getZ(i)+twist+7*y
    p.setXYZ(
      i,
      p.getX(i) * taper + Math.sin(vein)*.021 + lean * y * stone.h,
      p.getY(i) + (y > 0.95 ? Math.cos(vein)*.061 : 0),
      p.getZ(i) * taper + .018*Math.sin(vein*1.4),
    )
  }
  g.rotateY(twist)
  // Sunk a little so no gap shows on a slope.
  g.translate(stone.x, ground + stone.h / 2 - 0.15, stone.z)
  return tinted(g, 0x6d6b66, 0x58604a)
}

/** Grey stone with lichen-green toward the foot. */
function tinted(g: T.BufferGeometry, stone: number, lichen: number) {
  g.computeVertexNormals()
  const p = g.attributes.position!,
    colors: number[] = []
  const a = new T.Color(stone),
    b = new T.Color(lichen),
    c = new T.Color()
  let low = Infinity,
    high = -Infinity
  for (let i = 0; i < p.count; i++) {
    low = Math.min(low, p.getY(i))
    high = Math.max(high, p.getY(i))
  }
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) - low) / Math.max(0.01, high - low)
    c.copy(b)
      .lerp(a, Math.min(1, t * 1.6))
      .multiplyScalar(0.9 + 0.2 * rng())
    colors.push(c.r, c.g, c.b)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return g.index ? g.toNonIndexed() : g
}

function boulder(
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
) {
  const g = project(cairnStone(x+z,true))
  const p = g.attributes.position!
  for (let i = 0; i < p.count; i++)
    p.setXYZ(
      i,
      p.getX(i) * sx,
      p.getY(i) * sy,
      p.getZ(i) * sz,
    )
  g.rotateY(rng() * 6.28)
  g.translate(x, y, z)
  return tinted(g, 0x726f69, 0x5c6450)
}

export function landmarks(land: Land) {
  const parts: T.BufferGeometry[] = []
  for (const stone of [...shipStones(), bautaStone])
    parts.push(standing(stone, land.height(stone.x, stone.z)))
  // The ledge: a flat slab jutting over the lip of the fall.
  const ledgeY = regionHeight(fallsLedge.x, fallsLedge.z) + 0.12
  const slab = new T.BoxGeometry(fallsLedge.w, 0.42, fallsLedge.d, 4, 1, 4)
  const sp = slab.attributes.position!
  for (let i = 0; i < sp.count; i++)
    if (sp.getY(i) < 0) sp.setY(i, sp.getY(i) - .125*(1+Math.cos(6*sp.getX(i)+2*sp.getZ(i))))
  slab.rotateY(fallsLedge.yaw)
  slab.translate(fallsLedge.x, ledgeY - 0.21, fallsLedge.z)
  parts.push(tinted(slab, 0x6f6c66, 0x5d6551))
  // A cairn of stacked stones beside the ledge.
  let y = regionHeight(cairn.x, cairn.z) - 0.05
  for (let i = 0; i < 6; i++) {
    const r = cairn.r * (1 - i * 0.13)
    const h = 0.16 + 0.06 * rng()
    parts.push(
      boulder(
        cairn.x + (rng() - 0.5) * 0.08,
        y + h / 2,
        cairn.z + (rng() - 0.5) * 0.08,
        r,
        h / 2 + 0.03,
        r * 0.85,
      ),
    )
    y += h
  }
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    ...surface('rock'),
    roughness: 0.95,
  })
  exposed(material)
  const mesh = new T.Mesh(mergeGeometries(parts)!, material)
  mesh.name = 'ravnhavn:landmarks'
  mesh.castShadow = mesh.receiveShadow = true
  for (const part of parts) part.dispose()
  return mesh
}
