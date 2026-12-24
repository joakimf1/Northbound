import { crafted } from './craft.ts'
import { palette, type Joinery } from './joinery.ts'
import { day } from './daylight.ts'
import { exposed } from './weather.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random, type Land } from './cove.ts'
import { project, projectTimber, surface } from './grain.ts'
import { homesteadRoom, lampFlame } from './homestead-room.ts'
import { lampLight } from './night-lights.ts'
import {
  bench,
  chest,
  house,
  houseWalls,
  shed,
  timberPile,
} from './homestead-layout.ts'

export function homestead(land: Land, clock: T.IUniform<number> = { value: 0 }) {
  const root = new T.Group()
  root.name = 'ravnhavn:smallholding'
  const rng = random(72019)
  const wood = new T.MeshStandardMaterial({
    ...surface('wood'),
    roughnessMap: null,
    roughness: 0.85,
    vertexColors: true,
  })
  const rubble = new T.MeshStandardMaterial({
    ...surface('rock'),
    roughnessMap: null,
    roughness: 0.96,
    vertexColors: true,
  })
  const exposedStone = new T.MeshStandardMaterial({
    ...surface('rock'),
    vertexColors: true,
  })
  exposed(exposedStone, {
    damp: 0.1,
    absorption: 1.34,
    wetRoughness: 0.23,
    poolLight: 0.08,
  })
  // Logs, footings and roofs come from the carpenter's bench.
  const plans: ((j: Joinery) => void)[] = []
  const bundles = new Map<T.Material, T.BufferGeometry[]>()
  function add(g: T.BufferGeometry, color: number, material: T.Material, laid = false) {
    if (!laid) project(g, material === wood)
    const tone = new T.Color(color).multiplyScalar(0.87 + 0.24 * rng())
    const data = new Float32Array(g.attributes.position!.count * 3)
    for (let i = 0; i < data.length; i += 3) tone.toArray(data, i)
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    const list = bundles.get(material) ?? []
    list.push(g.index ? g.toNonIndexed() : g)
    if (g.index) g.dispose()
    bundles.set(material, list)
  }

  function board(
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
    const box = new T.BoxGeometry(w, h, d), timber = material === wood
    const piece = timber ? projectTimber(box, x * 1.37 + y * 2.13 + z * 3.31) : box
    add(piece.rotateX(pitch).translate(x, y, z), color, material, timber)
  }

  function bake(group: T.Group) {
    for (const [material, parts] of bundles) {
      const mesh = new T.Mesh(mergeGeometries(parts)!, material)
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
      parts.forEach((part) => part.dispose())
    }
    bundles.clear()
    const joinery = plans.splice(0)
    if (joinery.length)
      group.add(crafted(72019, (j) => joinery.forEach((plan) => plan(j)), { name: group.name, reach: 24 }))
  }
  // Flat rubble and paving follow the actual land surface. Keep the top
  // within a few centimetres of the walkable terrain beneath.
  function flatStone(x: number, z: number, w: number, d: number, tint: number) {
    const paver = new T.CylinderGeometry(1, 1, 0.049, 6)
    paver.scale(w, 0.93, d).rotateY(rng() * 0.23)
    const vertices = paver.attributes.position!
    for (let i = 0; i < vertices.count; i++) {
      const px = x + vertices.getX(i),
        pz = z + vertices.getZ(i)
      vertices.setXYZ(i, px, land.height(px, pz) + vertices.getY(i) + 0.01, pz)
    }
    paver.computeVertexNormals()
    add(paver, tint, exposedStone)
  }
  const floor = land.height(house.x, house.z)
  for (const wall of houseWalls) {
    const across = wall.w > wall.d
    board(
      wall.x,
      floor + wall.h / 2,
      wall.z,
      across ? wall.w : 0.13,
      wall.h,
      across ? 0.13 : wall.d,
      0x37271d,
    )
    const rows = Math.ceil(wall.h / 0.205), pitch = wall.h / rows
    plans.push((j) => {
      for (let row = 0; row < rows; row++) {
        // Logs lie half a course higher along the gables, where they cross.
        const y = floor + 0.1 + (row + (across ? 0 : 0.5)) * pitch, long = across ? wall.w / 2 : wall.d / 2
        // The two front walls stop at the door posts.
        const front = across && wall.z < house.z
        const low = -long - (front && wall.x > house.x ? 0 : 0.2), high = long + (front && wall.x < house.x ? 0 : 0.2)
        const tone = j.tone(row < 2 ? 0x6b5a48 : 0x85633f, 0.17)
        if (across) j.log(new T.Vector3(wall.x + low, y, wall.z), new T.Vector3(wall.x + high, y, wall.z), 0.118, tone)
        else if (row < rows - 1) j.log(new T.Vector3(wall.x, y, wall.z + low), new T.Vector3(wall.x, y, wall.z + high), 0.118, tone)
      }
    })
  }
  plans.push((j) => j.footing(house.x, house.z, house.w, house.d, floor + 0.04, land.height,
    (x, z) => z < house.z - house.d / 2 + 0.1 && Math.abs(x - house.x) < 0.78))
  // Close the span to the eaves without lowering the door clearance.
  const lintelBottom = 2.075
  for (const x of [house.x - 0.76, house.x + 0.76])
    board(x, floor + lintelBottom / 2, house.z - house.d / 2, 0.22, lintelBottom, 0.36, 0x634027)
  const lintelTop = house.h - 0.01
  board(
    house.x,
    floor + (lintelBottom + lintelTop) / 2,
    house.z - house.d / 2,
    1.91,
    lintelTop - lintelBottom,
    0.36,
    0x8c633e,
  )
  board(
    house.x,
    floor + 0.02,
    house.z - house.d / 2 - 0.12,
    1.41,
    0.06,
    0.44,
    0x877e67,
    rubble,
  )
  // It is dark between the boards, not green.
  board(house.x, floor, house.z, house.w - 0.2, 0.03, house.d - 0.2, 0x17110c)
  // The last board rides on the slope that begins under the back wall.
  for (let z = -house.d / 2 + 0.08; z < house.d / 2; z += 0.28)
    board(
      house.x,
      floor + (z > house.d / 2 - 0.1 ? 0.036 : 0.012),
      house.z + z,
      house.w - 0.16,
      0.036,
      0.275,
      0x76583d,
    )

  for (let i = 0; i < 11; i++) {
    const z = house.z - house.d * 0.5 - 0.17 - i * 0.24
    const x = house.x + 0.26 * Math.sin(i * 0.37)
    flatStone(
      x,
      z,
      0.51 + 0.11 * rng(),
      0.135 + 0.041 * rng(),
      i % 3 === 0 ? 0x919183 : 0x7b786d,
    )
  }
  // A carved door frame reads as an entrance from across the yard.
  for (const side of [-1, 1]) {
    const x = house.x + side * 0.765
    for (let i = 0; i < 4; i++)
      board(
        x,
        floor + 0.74 + i * 0.245,
        house.z - house.d / 2 - 0.188,
        0.091,
        0.028,
        0.027,
        0x473021,
        wood,
        -0.39,
      )
  }
  for (let i = 0; i < 12; i++)
    board(
      house.x + (i - 5.5) * 0.115,
      floor + 2.2,
      house.z - house.d / 2 - 0.219,
      0.072,
      0.065,
      0.022,
      i % 2 === 0 ? 0xa38454 : 0x6c492f,
      wood,
      0.28,
    )
  function roof(plot: typeof house, y: number, damaged: boolean) {
    const rise = plot.d * 0.36
    const pitch = Math.atan2(rise, plot.d / 2)
    const length = Math.hypot(rise, plot.d / 2)
    const eave = y + plot.h
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 5; i++)
        board(
          plot.x + (plot.w - 0.1) * (i / 5 - 0.5),
          eave + rise / 2 - 0.05,
          plot.z + (side * plot.d) / 4,
          0.105,
          0.17,
          length + 0.36,
          0x583b27,
          wood,
          side * pitch,
        )
      plans.push((j) => j.gable(plot.x + (side * plot.w) / 2, plot.z, plot.d, eave, rise + 0.05, side as 1 | -1, palette.grey))
    }
    const reach = 0.42
    const cover = { x: plot.x, y: eave + rise + 0.1, z: plot.z, length: plot.w + 0.7, depth: plot.d + reach * 2, drop: (rise * (plot.d / 2 + reach)) / (plot.d / 2), sag: 0.03 }
    // The storm took the middle of the front slope.
    const torn = (u: number, t: number, side: number) =>
      side < 0 && t > 0.14 && t < 0.86 && u > 0.2 + 0.07 * Math.sin(t * 17) && u < 0.86 + 0.05 * Math.sin(t * 23)
    plans.push((j) => {
      if (plot === shed && damaged) j.shakes(cover, { moss: 0.3, gap: torn })
      else j.shakes(cover, { moss: 0.3, tint: plot === shed ? (u, t, side) => (torn(u, t, side) ? 0xa98656 : undefined) : undefined })
      j.bargeboards(cover, { wide: 0.18 })
    })
  }
  roof(house, floor, false)

  const benchY = land.height(bench.x, bench.z)
  for (const side of [-1, 1]) {
    board(
      bench.x + side * 0.48,
      benchY + 0.37,
      bench.z,
      0.16,
      0.78,
      0.48,
      0x6b492d,
    )
    board(
      bench.x + side * 0.24,
      benchY + 0.88,
      bench.z - 0.04,
      0.43,
      0.08,
      0.23,
      0xa7895d,
    )
  }
  board(bench.x, benchY + 0.79, bench.z, bench.w, 0.13, bench.d, 0x8a603d)
  const shedY = land.height(shed.x, shed.z)
  const courses = Math.ceil(shed.h / 0.19)
  const course = shed.h / courses
  plans.push((j) => {
    for (let row = 0; row < courses; row++) {
      const y = shedY + 0.09 + row * course, tone = () => j.tone(row < 2 ? 0x6b5a48 : 0x7b5f42, 0.17)
      for (const side of [-1, 1]) {
        const x = shed.x + (side * shed.w) / 2
        j.log(new T.Vector3(x, y, shed.z - shed.d / 2), new T.Vector3(x, y, shed.z + shed.d / 2 + 0.18), 0.108, tone())
      }
      if (row < courses - 1) j.log(new T.Vector3(shed.x - shed.w / 2 - 0.18, y + course / 2, shed.z + shed.d / 2), new T.Vector3(shed.x + shed.w / 2 + 0.18, y + course / 2, shed.z + shed.d / 2), 0.108, tone())
    }
  })
  for (const side of [-1, 1])
    board(
      shed.x + side * shed.w * 0.43,
      shedY + shed.h * 0.5,
      shed.z - shed.d * 0.5,
      0.22,
      shed.h,
      0.23,
      0x583d29,
    )
  for (let i = 0; i < 8; i++) {
    const z = shed.z + (i - 3.5) * 0.34
    const x = shed.x - shed.w * 0.5 - 0.14
    flatStone(x, z, 0.23, 0.24, i % 3 ? 0x6c695f : 0x707257)
  }
  const rackY = land.height(timberPile.x, timberPile.z)
  for (const side of [-1, 1]) {
    board(
      timberPile.x + side * 0.85,
      rackY + 0.28,
      timberPile.z,
      0.13,
      0.67,
      0.77,
      0x694a32,
    )
    board(
      timberPile.x,
      rackY + 0.29,
      timberPile.z + side * 0.35,
      1.95,
      0.12,
      0.1,
      0x694a32,
    )
  }
  // A recessed shutter and pegged rails on the blank wall by the bench.
  const front = house.z - house.d / 2
  const centre = house.x + 1.81
  board(centre, floor + 1.45, front - 0.125, 1.01, 0.96, 0.05, 0x2d2119)
  for (let i = -3; i <= 3; i++)
    board(
      centre + 0.129 * i,
      floor + 1.45,
      front - 0.169,
      0.119,
      0.78,
      0.06,
      0x715138,
    )
  for (const side of [-1, 1]) {
    board(
      centre + side * 0.5,
      floor + 1.45,
      front - 0.174,
      0.095,
      0.93,
      0.13,
      0x493326,
    )
    board(
      centre,
      floor + 1.45 + side * 0.45,
      front - 0.192,
      1.21,
      0.106,
      0.21,
      0x865d38,
    )
    board(
      centre,
      floor + 1.45 + side * 0.245,
      front - 0.219,
      0.858,
      0.071,
      0.048,
      0x44301f,
    )
    for (const end of [-1, 1])
      add(
        new T.CylinderGeometry(0.023, 0.023, 0.04, 8)
          .rotateX(Math.PI / 2)
          .translate(
            centre + end * 0.338,
            floor + 1.45 + side * 0.245,
            front - 0.245,
          ),
        0x342a20,
        wood,
      )
  }
  bake(root)

  const damaged = new T.Group(),
    repaired = new T.Group()
  roof(shed, shedY, true)
  bake(damaged)
  roof(shed, shedY, false)
  bake(repaired)
  const logs = new T.Group()
  const pileY = land.height(timberPile.x, timberPile.z)
  plans.push((j) => {
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 4 - row; i++) {
        const y = pileY + 0.1 + row * 0.165,
          z = timberPile.z + (i - (3 - row) / 2) * 0.195,
          long = timberPile.w / 2 - 0.03 * ((row * 5 + i * 7) % 4)
        j.log(new T.Vector3(timberPile.x - long, y, z), new T.Vector3(timberPile.x + long, y, z), 0.095, j.tone(row === 2 ? 0x8c683f : 0x6d543b), { sides: 8, joints: 3, crook: 0.1 })
      }
  })
  bake(logs)
  root.add(damaged, repaired, logs)
  repaired.visible = false

  // The furniture stands on the boards; the door and the middle stay clear.
  const stand = new T.Vector3(house.x, floor + 0.03, house.z)
  root.add(crafted(72020, homesteadRoom, { name: 'ravnhavn:smallholding/room', frame: new T.Matrix4().setPosition(stand), reach: 11, indoors: true }))
  // One local light keeps the storage chest readable under the roof.
  const lamp = new T.PointLight(0xffb781, 1.65, 3.95)
  lamp.position.set(house.x + lampFlame.x, floor + 1.28, house.z + lampFlame.z)
  root.add(lamp, lampLight(stand.add(lampFlame), clock))
  return {
    root,
    update(roofFixed: boolean, hasTimber: boolean) {
      lamp.intensity = 1.65 + (1 - day.value) * 0.85
      damaged.visible = !roofFixed
      repaired.visible = roofFixed
      logs.visible = hasTimber
    },
  }
}
