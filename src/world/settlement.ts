import { cottage, woodpile } from './cottage.ts'
import { crafted } from './craft.ts'
import { exposed } from './weather.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random, type Land } from './cove.ts'
import { project, projectGround, surface } from './grain.ts'
import { dwellings, fields } from './ravnhavn-layout.ts'

export function settlement(land: Land) {
  const root = new T.Group()
  const rng = random(3061)
  const wood = new T.MeshStandardMaterial({
    ...surface('wood'),
    vertexColors: true,
  })
  const stone = new T.MeshStandardMaterial({
    ...surface('rock'),
    vertexColors: true,
  })
  const earth = new T.MeshStandardMaterial({
    ...surface('earth'),
    vertexColors: true,
  })
  const clean = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.91,
  })
  exposed(wood, { patina:true, absorption: 0.52, wetRoughness: 0.3, poolLight: 0.1 })
  exposed(stone, {
    absorption: 1.35,
    damp: 0.18,
    wetRoughness: 0.14,
    poolLight: 0.26,
  })
  exposed(earth, { patina:true, absorption: 0.85, wetRoughness: 0.59, poolLight: 0.04 })
  const batches = new Map<T.Material, T.BufferGeometry[]>()
  function add(g: T.BufferGeometry, color: number, material: T.Material) {
    const c = new T.Color(color).multiplyScalar(0.83 + 0.26 * rng())
    const colors = new Float32Array(g.attributes.position!.count * 3)
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    const geometry = g.index ? g.toNonIndexed() : g
    if (g !== geometry) g.dispose()
    const list = batches.get(material) ?? []
    if (!batches.has(material)) batches.set(material, list)
    list.push(geometry)
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    material = wood,
    pitch = 0,
  ) {
    add(
      new T.BoxGeometry(w, h, d).rotateX(pitch).translate(x, y, z),
      color,
      material,
    )
  }
  function finish(name: string) {
    for (const [material, parts] of batches) {
      const geometry = mergeGeometries(parts)!
      if (material === earth) projectGround(geometry)
      else if (material !== clean) project(geometry, material === wood)
      const mesh = new T.Mesh(geometry, material)
      mesh.name = name
      mesh.castShadow = !name.endsWith(':field') || material === wood
      mesh.receiveShadow = true
      root.add(mesh)
      for (const part of parts) part.dispose()
    }
    batches.clear()
  }

  dwellings.forEach((house, i) => {
    const { x, z, w, d } = house
    const floor = 0.06 + Math.max(...[-1, 1].flatMap((i) =>
      [-1, 1].map((k) => land.height(x + (i * w) / 2, z + (k * d) / 2))))
    root.add(crafted(3061 + i, (j) => {
      const grass = cottage(j, house, floor, land.height)
      // Firewood under the eaves at the back, where nobody walks.
      if (w > 3.5) {
        const px = x + w * 0.18, pz = z + d / 2 + 0.14
        woodpile(j, px, Math.max(land.height(px - 0.8, pz + 0.2), land.height(px + 0.8, pz + 0.2)), pz, Math.min(2.4, w * 0.42), 8, Math.PI)
      }
      return grass
    }, { name: 'ravnhavn:buildings' }))
  })

  for (const { x, z, w, d } of fields) {
    const soil = new T.PlaneGeometry(
      w,
      d,
      Math.ceil(w * 3),
      Math.ceil(d * 3),
    ).rotateX(-Math.PI / 2)
    const p = soil.attributes.position!
    for (let i = 0; i < p.count; i++) {
      const px = x + p.getX(i),
        pz = z + p.getZ(i)
      p.setXYZ(i, px, land.height(px, pz) + 0.017, pz)
    }
    soil.computeVertexNormals()
    add(soil, 0x5b3929, earth)
    for (let px = x - w / 2 + 0.29; px < x + w / 2; px += 0.48)
      for (let pz = z - d / 2 + 0.22; pz < z + d / 2; pz += 0.38) {
        const y = land.height(px, pz)
        const blades: number[] = []
        for (let i = 0; i < 6; i++) {
          const angle = i * 2.399 + rng() * 0.36
          const dx = Math.cos(angle),
            dz = Math.sin(angle)
          const reach = 0.08 + rng() * 0.11,
            tip = 0.18 + rng() * 0.24
          blades.push(
            px - 0.014 * dz,
            y + 0.016,
            pz + 0.014 * dx,
            px + 0.014 * dz,
            y + 0.016,
            pz - 0.014 * dx,
            px + dx * reach,
            y + tip,
            pz + dz * reach,
          )
        }
        const plant = new T.BufferGeometry()
        plant.setAttribute('position', new T.Float32BufferAttribute(blades, 3))
        plant.setAttribute(
          'uv',
          new T.Float32BufferAttribute(new Float32Array(36), 2),
        )
        plant.computeVertexNormals()
        add(plant, 0x9b9249, clean)
      }
    for (const side of [-1, 1])
      for (let pz = z - d / 2; pz <= z + d / 2; pz += 1.28) {
        const px = x + side * (w / 2 + 0.16)
        box(px, land.height(px, pz) + 0.37, pz, 0.12, 0.79, 0.13, 0x68503c)
      }
  }
  finish('ravnhavn:field')

  for (const [x, z, label] of [
    [-2.45, 14.3, 'SMITHY'],
    [2.1, 23, 'FARMS'],
  ] as const) {
    const y = land.height(x, z)
    box(x, y + 0.66, z, 0.11, 1.36, 0.11, 0x654129)
    box(x, y + 1.17, z, 0.86, 0.26, 0.13, 0x68452f)
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 72
    const context = canvas.getContext('2d')!
    context.fillStyle = '#68452f'
    context.fillRect(0, 0, 256, 72)
    context.font = 'bold 35px Georgia'
    context.fillStyle = '#decaa0'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(label, 128, 38)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    const sign = new T.Mesh(
      new T.PlaneGeometry(0.84, 0.24),
      new T.MeshStandardMaterial({ map, roughness: 0.94 }),
    )
    sign.rotation.y = Math.PI
    sign.position.set(x, y + 1.17, z - 0.067)
    root.add(sign)
  }
  finish('ravnhavn:wayfinding')
  return root
}
