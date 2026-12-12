import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { barleyPlot } from './homestead-layout.ts'
import type { BarleyStage } from './barley-state.ts'
import { random, type Land } from './cove.ts'
import { exposed } from './weather.ts'
import { project, surface } from './grain.ts'
import { vegetationWind } from './vegetation-wind.ts'

const rows = 5
const stations = 10

function barleyGeometry() {
  const parts: T.BufferGeometry[] = []
  function tint(g: T.BufferGeometry, color: number) {
    const c = new T.Color(color)
    const data = new Float32Array(g.attributes.position!.count * 3)
    for (let i = 0; i < data.length; i += 3) c.toArray(data, i)
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    parts.push(g)
  }
  for (const [x, z, h, lean] of [
    [-0.058, -0.023, 0.66, 0.14],
    [0.02, 0.055, 0.76, -0.09],
    [0.087, -0.044, 0.61, -0.19],
  ] as const) {
    const stem = new T.CylinderGeometry(0.006, 0.01, h, 5).translate(
      0,
      h / 2,
      0,
    )
    tint(stem.rotateZ(lean).translate(x, 0, z), 0x8e864d)
    const head = new T.SphereGeometry(1, 6, 5)
      .scale(0.042, 0.121, 0.041)
      .translate(0, h - 0.017, 0)
    tint(head.rotateZ(lean).translate(x, 0, z), 0xc7a15b)
    const awn = new T.ConeGeometry(0.019, 0.125, 4).translate(0, h + 0.133, 0)
    tint(awn.rotateZ(lean).translate(x, 0, z), 0xe1bf78)
    const leaf = new T.ConeGeometry(0.021, 0.26, 4)
      .rotateZ(lean > 0 ? 0.8 : -0.91)
      .translate(x + (lean > 0 ? -0.06 : 0.07), h * 0.55, z)
    tint(leaf, 0x9f8749)
  }
  const geometry = mergeGeometries(parts)!
  for (const part of parts) part.dispose()
  return geometry
}

export function makeBarleyPlot(land: Land) {
  const { x, z, w, d } = barleyPlot
  const root = new T.Group()
  root.name = 'ravnhavn:holding/barley-plot'
  const rowWidth = w / rows
  const soil = new T.PlaneGeometry(w, d, rows * 4, 18).rotateX(-Math.PI / 2)
  const pos = soil.attributes.position!
  const colors = new Float32Array(pos.count * 3)
  const rng = random(49357)
  const dirt = new T.Color(0x5d4031),
    ridge = new T.Color(0x8b6650),
    color = new T.Color()
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i),
      pz = pos.getZ(i)
    const furrow = (1 - Math.cos(((px + w / 2) / rowWidth) * Math.PI * 2)) / 2
    const elevation = land.height(x + px, z + pz)
    pos.setXYZ(i, x + px, elevation + 0.034 + furrow * 0.049, z + pz)
    color
      .copy(dirt)
      .lerp(ridge, furrow * 0.67)
      .multiplyScalar(0.91 + rng() * 0.16)
    color.toArray(colors, i * 3)
  }
  soil.setAttribute('color', new T.BufferAttribute(colors, 3))
  soil.computeVertexNormals()
  const earth = new T.MeshStandardMaterial({
    ...surface('earth'),
    vertexColors: true,
    roughness: 0.96,
  })
  exposed(earth, { absorption: 0.9, wetRoughness: 0.57, poolLight: 0.02 })
  const ground = new T.Mesh(project(soil), earth)
  ground.receiveShadow = true
  root.add(ground)

  const sprout = new T.BufferGeometry()
  sprout.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        -0.02, 0, 0, 0.013, 0, 0, -0.12, 0.24, -0.018, -0.012, 0, 0, 0.014, 0,
        0, 0.11, 0.34, 0.032, 0, 0, -0.013, 0, 0, 0.013, 0.028, 0.29, 0.12,
      ],
      3,
    ),
  )
  sprout.computeVertexNormals()
  const leaf = new T.MeshLambertMaterial({
    color: 0x72934e,
    side: T.DoubleSide,
  })
  const mature = new T.MeshLambertMaterial({ vertexColors: true })
  vegetationWind(leaf, 0.14)
  vegetationWind(mature, 0.105)
  const count = rows * stations
  const groups: Record<Exclude<BarleyStage, 'empty'>, T.InstancedMesh> = {
    sown: new T.InstancedMesh(
      new T.IcosahedronGeometry(0.029, 0),
      new T.MeshLambertMaterial({ color: 0xac8350 }),
      count,
    ),
    sprout: new T.InstancedMesh(sprout, leaf, count),
    ripe: new T.InstancedMesh(barleyGeometry(), mature, count),
    cut: new T.InstancedMesh(
      new T.CylinderGeometry(0.013, 0.026, 0.096, 4),
      new T.MeshLambertMaterial({ color: 0x94764f }),
      count,
    ),
  }
  const dummy = new T.Object3D()
  for (let row = 0; row < rows; row++)
    for (let i = 0; i < stations; i++) {
      const index = row * stations + i
      const px = x - w / 2 + (row + 0.5) * rowWidth + (rng() - 0.5) * 0.13
      const pz = z - d / 2 + ((i + 0.5) * d) / stations + (rng() - 0.5) * 0.12
      const y = land.height(px, pz) + 0.068
      const size = 0.72 + rng() * 0.3
      const angle = rng() * Math.PI * 2
      for (const [stage, mesh] of Object.entries(groups)) {
        dummy.position.set(px, y + (stage === 'cut' ? 0.045 : 0), pz)
        dummy.rotation.set(0, angle, 0)
        dummy.scale.setScalar(size)
        dummy.updateMatrix()
        mesh.setMatrixAt(index, dummy.matrix)
      }
    }
  for (const mesh of Object.values(groups)) {
    mesh.visible = false
    mesh.receiveShadow = true
    // Small growth detail is excluded from the distant water reflection.
    mesh.layers.set(1)
    root.add(mesh)
  }
  let stage: BarleyStage = 'empty'
  return {
    root,
    update(next: BarleyStage) {
      if (stage === next) return
      if (stage !== 'empty') groups[stage].visible = false
      if (next !== 'empty') groups[next].visible = true
      stage = next
    },
  }
}
