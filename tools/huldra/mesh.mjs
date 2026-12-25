// Sculpt in millimetres, +Z forward. Bake one skinned GLB with a primitive per finish.
import { grain } from './grain.mjs'
import { Document, NodeIO } from '@gltf-transform/core'
import { BufferGeometry, Float32BufferAttribute, Color, Matrix4, Vector3 } from 'three'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const { sin, cos, PI, abs, exp, sqrt } = Math
export const tau = PI * 2
export const vec = (...xyz) => new Vector3(...xyz)
export const tone = (hex, light = 1) => new Color(hex).multiplyScalar(light)
export const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const bell = (x, y = 0) => exp(-x * x - y * y)
let seed = 1423
export const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const parts = new Map(),
  joints = []
export function joint(name, parent, x, y, z) {
  const id = joints.length
  joints.push({ name, parent, at: vec(x, y, z).multiplyScalar(0.001) })
  return id
}
export const root = joint('Stand', null, 0, 0, 0)
export const hips = joint('Balance', root, 0, 900, 0)
export const chest = joint('Breath', hips, 0, 1060, 0)
export const head = joint('Gaze', chest, 0, 1490, 0)
export const eyes = joint('Blink', head, 0, 1580, 0)
export const mix = (a, b, t) => [a, b, 1 - t, t]

export function grid(finish, n, m, point, wrap = true, reverse = false) {
  if (!parts.has(finish)) parts.set(finish, { p: [], c: [], uv: [], index: [], j: [], w: [] })
  const { p, c, uv, index, j, w } = parts.get(finish)
  const start = p.length / 3,
    cols = wrap ? n : n + 1
  for (let row = 0; row <= m; row++)
    for (let i = 0; i < cols; i++) {
      const [x, y, z, color, skin, u = (x + 0.51 * z) / 160, v = y / 160] = point(i / n, row / m)
      p.push(x * 0.001, y * 0.001, z * 0.001)
      c.push(...(typeof color === 'number' ? tone(color) : color).toArray())
      const [a, b, wa, wb] = Array.isArray(skin) ? skin : [skin, 0, 1, 0]
      j.push(a, b, 0, 0)
      w.push(wa, wb, 0, 0)
      uv.push(u, v)
      if (row === m || i === n) continue
      const l = start + row * cols + i,
        r = l + ((i + 1) % cols) - i
      if (reverse) index.push(l, l + cols, r, r, l + cols, r + cols)
      else index.push(l, r, l + cols, r, r + cols, l + cols)
    }
}

export function oval(finish, [x, y, z], [rx, ry, rz], color, skin, n = 16, m = 10) {
  grid(finish, n, m, (u, t) => {
    const a = tau * u,
      b = PI * (t - 0.5) * 0.9999
    return [x + rx * sin(a) * cos(b), y + ry * sin(b), z + rz * cos(a) * cos(b), color, skin]
  })
}

// Parallel transport around a path to keep the grooves aligned through bends.
export function strand(finish, path, radius, color, skin, steps = 16, sides = 7, flat = 1) {
  const centers = Array.from({ length: steps + 1 }, (_, i) => vec(...path(i / steps)))
  let axis = vec(1, 0, 0)
  const frames = centers.map((_, i) => {
    const tangent = centers[Math.min(i + 1, steps)]
      .clone()
      .sub(centers[Math.max(i - 1, 0)])
      .normalize()
    if (abs(axis.dot(tangent)) > 0.99) axis = vec(0, 0, 1)
    axis = axis.clone().addScaledVector(tangent, -axis.dot(tangent)).normalize()
    return [axis, axis.clone().cross(tangent)]
  })
  grid(
    finish,
    sides,
    steps,
    (u, t) => {
      const k = Math.round(t * steps),
        a = tau * u,
        r = typeof radius === 'function' ? radius(t) : radius
      const [xx, zz] = frames[k]
      const pt = centers[k]
        .clone()
        .addScaledVector(xx, r * sin(a))
        .addScaledVector(zz, flat * r * cos(a))
      return [
        ...pt.toArray(),
        typeof color === 'function' ? color(u, t) : color,
        typeof skin === 'function' ? skin(t) : skin,
        u,
        t,
      ]
    },
    false,
  )
}

export function profile(rows, y) {
  let i = 0
  while (i < rows.length - 2 && rows[i + 1][0] < y) i++
  const [a, b, c, d] = [rows[Math.max(0, i - 1)], rows[i], rows[i + 1], rows[Math.min(rows.length - 1, i + 2)]]
  const h = c[0] - b[0],
    t = Math.max(0, Math.min(1, (y - b[0]) / h))
  return b.slice(1).map((p, k) => {
    const j = k + 1
    return (
      p +
      (c[j] - p) * t * t * (3 - 2 * t) +
      h * t * (1 - t) * (((1 - t) * (c[j] - a[j])) / (c[0] - a[0]) - (t * (d[j] - p)) / (d[0] - b[0]))
    )
  })
}
export async function save() {
  const doc = new Document(),
    scene = doc.createScene('Grove'),
    mesh = doc.createMesh('Huldra'),
    skin = doc.createSkin('Grove')
  const buffer = doc.createBuffer()
  const attr = (data, type, size = Float32Array) =>
    doc.createAccessor().setBuffer(buffer).setType(type).setArray(new size(data))
  const nodes = joints.map((j) => doc.createNode(j.name))
  const matrices = []
  joints.forEach(({ parent, at }, i) => {
    const offset = at.clone()
    if (parent != null) offset.sub(joints[parent].at)
    nodes[i].setTranslation(offset.toArray())
    ;(nodes[parent] ?? scene).addChild(nodes[i])
    skin.addJoint(nodes[i])
    matrices.push(...new Matrix4().makeTranslation(at.clone().negate()).toArray())
  })
  skin.setSkeleton(nodes[0]).setInverseBindMatrices(attr(matrices, 'MAT4'))
  for (const [name, { p, c, index, j, w, uv }] of parts) {
    if (![p, c, j, w, uv].every((data) => data.every(Number.isFinite))) throw Error(name)
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(p, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    const mat = doc
      .createMaterial(name)
      .setDoubleSided(true)
      .setMetallicFactor(name === 'Bronze' ? 0.68 : 0)
      .setRoughnessFactor({ Skin: 0.61, Flax: 0.56, Bronze: 0.38, Eye: 0.28 }[name] ?? 0.9)
    const texture = grain(name, rand)
    if (texture) mat.setBaseColorTexture(doc.createTexture(name).setImage(texture).setMimeType('image/png'))
    const primitive = doc
      .createPrimitive()
      .setMaterial(mat)
      .setIndices(attr(index, 'SCALAR', Uint32Array))
      .setAttribute('POSITION', attr(p, 'VEC3'))
      .setAttribute('NORMAL', attr(g.attributes.normal.array, 'VEC3'))
      .setAttribute('COLOR_0', attr(c, 'VEC3'))
      .setAttribute('TEXCOORD_0', attr(uv, 'VEC2'))
      .setAttribute('JOINTS_0', attr(j, 'VEC4', Uint16Array))
      .setAttribute('WEIGHTS_0', attr(w, 'VEC4'))
    mesh.addPrimitive(primitive)
    console.log(name, index.length / 3)
  }
  scene.addChild(doc.createNode('Huldra').setMesh(mesh).setSkin(skin))
  const dir = mkdtempSync(join(tmpdir(), 'huldra-')),
    file = join(dir, 'model.glb')
  await new NodeIO().write(file, doc)
  execFileSync(
    'node_modules/.bin/gltfpack',
    [
      '-i',
      file,
      '-o',
      'public/assets/characters/huldra.glb',
      '-cc',
      '-kn',
      '-km',
      '-kv',
      '-vp',
      '16',
      '-vn',
      '12',
      '-si',
      '0.58',
      '-se',
      '0.00045',
    ],
    { stdio: 'inherit' },
  )
  unlinkSync(file)
  rmdirSync(dir)
}
