import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random, type Land } from './cove.ts'
import { project, surface } from './grain.ts'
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
      if (material !== clean) project(geometry, material === wood)
      const mesh = new T.Mesh(geometry, material)
      mesh.name = name
      mesh.castShadow = !name.endsWith(':field') || material === wood
      mesh.receiveShadow = true
      root.add(mesh)
      for (const part of parts) part.dispose()
    }
    batches.clear()
  }

  for (const house of dwellings) {
    const { x, z, w, d, h, style } = house
    const corners = [-1, 1].flatMap((i) =>
      [-1, 1].map((j) => land.height(x + (i * w) / 2, z + (j * d) / 2)),
    )
    const floor = Math.max(...corners) + 0.06
    const bottom = Math.min(...corners) - 0.65
    for (const side of [-1, 1]) {
      for (let u = -w / 2 + 0.18; u < w / 2; u += 0.38)
        box(
          x + u,
          (floor + bottom) / 2,
          z + (side * d) / 2,
          0.385,
          floor - bottom,
          0.29,
          0x666260,
          stone,
        )
      box(
        x + (side * w) / 2,
        (floor + bottom) / 2,
        z,
        0.26,
        floor - bottom,
        d,
        0x666260,
        stone,
      )
      // Posts and horizontal wall logs with a continuous sill and lintel.
      for (const end of [-1, 1])
        box(
          x + (end * w) / 2,
          floor + h / 2,
          z + (side * d) / 2,
          0.22,
          h + 0.14,
          0.24,
          0x513a27,
        )
      for (let y = 0.12; y < h; y += 0.22) {
        box(x, floor + y, z + (side * d) / 2, w, 0.213, 0.17, 0x876342)
        box(x + (side * w) / 2, floor + y, z, 0.17, 0.213, d, 0x806040)
      }
      const rise = d * 0.31
      const angle = Math.atan2(rise, d / 2)
      const slope = Math.hypot(rise, d / 2)
      if (style === 'turf') {
        box(
          x,
          floor + h + rise / 2,
          z + (side * d) / 4,
          w + 0.65,
          0.2,
          slope + 0.4,
          0x53603a,
          earth,
          side * angle,
        )
        for (let i = 0; i < 20; i++) {
          const q = rng(),
            along = (rng() - 0.5) * w
          box(
            x + along,
            floor + h + rise * (1 - q) + 0.11,
            z + (side * q * d) / 2,
            0.24,
            0.08,
            0.2,
            0x6d753c,
            earth,
            side * angle,
          )
        }
      } else {
        // Short overlapping courses break up the roof silhouette.
        for (let row = 0; row < 5; row++) {
          const q = (row + 0.5) / 5
          for (let u = -w / 2 - 0.2; u < w / 2 + 0.21; u += 0.27)
            box(
              x + u,
              floor + h + rise * (1 - q),
              z + (side * q * d) / 2,
              0.29,
              0.11,
              slope / 5 + 0.1,
              0x544037,
              wood,
              side * angle,
            )
        }
      }
      for (let layer = 0.08; layer < rise; layer += 0.17)
        box(
          x + (side * w) / 2,
          floor + h + layer,
          z,
          0.16,
          0.173,
          d * (1 - layer / rise),
          0x795234,
        )
      box(
        x,
        floor + h + 0.03,
        z + side * (d / 2 + 0.13),
        w + 0.61,
        0.19,
        0.16,
        0x493122,
      )
    }
    box(x, floor + h + d * 0.31 + 0.07, z, w + 0.62, 0.15, 0.25, 0x493122)
    const door = house.id === 'upper-barn' ? 1.65 : 0.88
    box(x, floor + 0.88, z - d / 2 - 0.095, door, 1.76, 0.09, 0x533021)
    box(
      x,
      floor - 0.087,
      z - d / 2 - 0.25,
      door + 0.23,
      0.18,
      0.34,
      0x757165,
      stone,
    )
    for (const sign of [-1, 1]) {
      box(
        x + sign * (door / 2 + 0.05),
        floor + 0.91,
        z - d / 2 - 0.155,
        0.13,
        1.91,
        0.2,
        0x9a714c,
      )
      if (w > 3.5) {
        const window = sign * ((w / 2) * 0.63)
        box(
          x + window,
          floor + 1.34,
          z - d / 2 - 0.099,
          0.43,
          0.43,
          0.08,
          0x44352a,
        )
        box(
          x + window,
          floor + 1.11,
          z - d / 2 - 0.16,
          0.55,
          0.11,
          0.22,
          0x99704a,
        )
      }
    }
    box(x, floor + 1.83, z - d / 2 - 0.155, door + 0.31, 0.16, 0.21, 0x9a714c)
    finish('ravnhavn:building/' + house.id)
  }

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
    finish('ravnhavn:field')
  }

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
