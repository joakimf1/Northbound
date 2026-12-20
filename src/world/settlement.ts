import { wallLog } from './timber.ts'
import { exposed } from './weather.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random, type Land } from './cove.ts'
import { project, surface } from './grain.ts'
import { dwellings, fields, laneDistance } from './ravnhavn-layout.ts'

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
  const bedding = random(3907)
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
      box(
        x,
        (floor + bottom) / 2,
        z + (side * d) / 2,
        w,
        floor - bottom,
        0.23,
        0x413a32,
        stone,
      )
      box(
        x + (side * w) / 2,
        (floor + bottom) / 2,
        z,
        0.23,
        floor - bottom,
        d,
        0x413a32,
        stone,
      )
      // Terrain samples keep the exposed rubble course in contact with the pad.
      for (const edge of ['front', 'side'] as const) {
        const run = edge === 'front' ? w : d
        const count = Math.ceil(run / 0.43)
        for (let i = 0; i < count; i++) {
          const always = ((i + 0.5) * run) / count - run / 2
          const px = edge === 'front' ? x + always : x + side * (w / 2 + 0.138)
          const pz = edge === 'front' ? z + side * (d / 2 + 0.138) : z + always
          const base = land.height(px, pz)
          const cap = floor + 0.065
          const h = Math.max(0.17, cap - base + 0.1)
          const length = (run / count) * (0.9 + 0.13 * bedding())
          const tone = bedding() > 0.25 ? 0x70695c : 0x505346
          box(
            px,
            cap - h / 2,
            pz,
            edge === 'front' ? length : 0.24,
            h,
            edge === 'side' ? length : 0.24,
            tone,
            stone,
          )
          const fringe = 0.18 + bedding() * 0.19
          const gx = px + (edge === 'side' ? side * fringe : 0)
          const gz = pz + (edge === 'front' ? side * fringe : 0)
          if (
            laneDistance(gx, gz) < 1.05 ||
            (edge === 'front' && side < 0 && Math.abs(always) < 1.05)
          )
            continue
          const gy = land.height(gx, gz)
          add(
            new T.IcosahedronGeometry(1, 1)
              .scale(
                0.14 + 0.17 * bedding(),
                0.055 + 0.056 * bedding(),
                0.12 + 0.096 * bedding(),
              )
              .rotateY(bedding() * Math.PI)
              .translate(gx, gy - 0.009, gz),
            bedding() > 0.46 ? 0x6d7054 : 0x625b4d,
            stone,
          )
        }
      }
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
        add(
          wallLog(x, floor + y, z + (side * d) / 2, w, 0.232, 0.19),
          0x876342,
          wood,
        )
        add(
          wallLog(x + (side * w) / 2, floor + y, z, 0.19, 0.232, d),
          0x806040,
          wood,
        )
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
          const moss = new T.SphereGeometry(1,10,6)
            .scale(.22+.12*q,.063,.19+.07*Math.sin(i)).rotateX(side*angle)
            .translate(x+along,floor+h+rise*(1-q)+.118,z+side*q*d/2)
          add(moss, i%3 ? 0x6d753c : 0x526036, earth)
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
    const front = z - d/2
    const stain = house.id === 'netmakers-cottage' ? 0x385d59 :
      house.id === 'hearth-house' ? 0x853f29 : style === 'turf' ? 0x6a5336 : 0x604436
    const boards = Math.ceil(door/.16)
    box(x, floor+.88, front-.095, door, 1.76, .09, 0x35241e)
    for (let i=0; i<boards; i++)
      box(x-door/2+(i+.5)*door/boards, floor+.88, front-.15, door/boards-.008, 1.744, .035, stain)
    for (const y of [.31,1.43]) {
      box(x-door*.21, floor+y, front-.18, door*.61,.063,.029,0x302e28)
      for (const t of [-.43,-.18,.035])
        box(x+door*t,floor+y,front-.2,.024,.024,.016,0x9f855d)
    }
    add(new T.TorusGeometry(.062,.012,5,12).translate(x+door*.32,floor+.9,front-.212),0x88714b,wood)
    box(x+door*.32,floor+.959,front-.19,.042,.042,.07,0x403a2e)
    // Split shutters fold against the front wall outside the lit opening.
    if (w > 3.5) for (const side of [-1,1]) {
      const wx = x+side*w*.315
      for (const edge of [-1,1]) {
        const sx = wx+edge*.335
        box(sx,floor+1.36,front-.134,.185,.446,.054,stain)
        for (const y of [1.21,1.51]) box(sx,floor+y,front-.17,.203,.04,.027,0x543a28)
      }
    }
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
  }
  // All dwellings share one mesh per material: they never change after they
  // are built, and one draw per material replaces two or three per house in
  // the main view, the water reflection and the shadow map.
  finish('ravnhavn:buildings')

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
