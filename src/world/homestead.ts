import { wallLog } from './timber.ts'
import { day } from './daylight.ts'
import { exposed } from './weather.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random, type Land } from './cove.ts'
import { project, surface } from './grain.ts'
import {
  bench,
  chest,
  house,
  houseWalls,
  shed,
  timberPile,
} from './homestead-layout.ts'

export function homestead(land: Land) {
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
  const cloth = new T.MeshStandardMaterial({
    ...surface('cloth'),
    vertexColors: true,
  })
  const bundles = new Map<T.Material, T.BufferGeometry[]>()
  function add(g: T.BufferGeometry, color: number, material: T.Material) {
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
    add(
      new T.BoxGeometry(w, h, d).rotateX(pitch).translate(x, y, z),
      color,
      material,
    )
  }

  function bake(group: T.Group) {
    for (const [material, parts] of bundles) {
      const mesh = new T.Mesh(
        project(mergeGeometries(parts)!, material === wood),
        material,
      )
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
      parts.forEach((part) => part.dispose())
    }
    bundles.clear()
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
    const rows = Math.ceil(wall.h / 0.195)
    const pitch = wall.h / rows
    for (let row = 0; row < rows; row++) {
      const extension = row % 2 === 0 ? 0.39 : 0.28
      add(
        wallLog(
          wall.x,
          floor + 0.125 + row * pitch,
          wall.z,
          across ? wall.w + (wall.z < house.z ? 0.05 : extension) : 0.239,
          pitch * 1.04,
          across ? 0.24 : wall.d + extension,
        ),
        row < 2 ? 0x674a32 : 0x916c48,
        wood,
      )
    }
    board(
      wall.x,
      floor - 0.18,
      wall.z,
      wall.w + 0.045,
      0.44,
      wall.d + 0.045,
      0x615d51,
      rubble,
    )
  }
  for (const x of [house.x - 0.76, house.x + 0.76])
    board(x, floor + 1.15, house.z - house.d / 2, 0.22, 2.3, 0.36, 0x634027)
  // Close the span to the eaves without lowering the door clearance.
  const lintelBottom = 2.075
  const lintelTop = house.h + 0.085
  board(
    house.x,
    floor + (lintelBottom + lintelTop) / 2,
    house.z - house.d / 2,
    1.91,
    lintelTop - lintelBottom,
    0.42,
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
  for (let z = -house.d / 2 + 0.08; z < house.d / 2; z += 0.28)
    board(
      house.x,
      floor + 0.012,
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
  // Separate stones along the plinth break the silhouette without widening
  // the wall colliders or cluttering the opening.
  for (const side of [-1, 1])
    for (let i = 0; i < 12; i++) {
      const z = house.z - house.d * 0.5 + 0.19 + i * 0.38
      const x = house.x + side * (house.w * 0.5 + 0.175 + 0.07 * rng())
      const height = land.height(x, z)
      add(
        new T.IcosahedronGeometry(1, 0)
          .scale(0.15 + 0.09 * rng(), 0.15 + 0.04 * rng(), 0.23 + 0.04 * rng())
          .rotateY(rng() * 0.75)
          .translate(x, height + 0.049, z),
        i % 3 ? 0x6d685b : 0x676f4e,
        exposedStone,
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
  // Furnish only the perimeter; the doorway and central aisle stay clear.
  for (const x of [house.x - 2.13, house.x + 2.07])
    board(x, floor + 0.37, house.z + 0.24, 0.74, 0.16, 1.23, 0x745033)
  board(
    house.x + 2.07,
    floor + 0.51,
    house.z + 0.3,
    0.66,
    0.09,
    1.03,
    0x695445,
    cloth,
  )
  board(
    house.x + 2.07,
    floor + 0.58,
    house.z + 0.67,
    0.46,
    0.1,
    0.27,
    0xb0a18a,
    cloth,
  )
  board(
    house.x + 2.54,
    floor + 1.19,
    house.z + 0.57,
    0.47,
    0.085,
    1.2,
    0x855a3b,
  )

  function roof(plot: typeof house, y: number, damaged: boolean) {
    const rise = plot.d * 0.36
    const pitch = Math.atan2(rise, plot.d / 2)
    const length = Math.hypot(rise, plot.d / 2)
    const eave = y + plot.h
    const rows = 6
    const sections = Math.ceil((plot.w + 0.55) / 0.31)
    const width = (plot.w + 0.55) / sections
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 5; i++)
        board(
          plot.x + plot.w * (i / 5 - 0.5),
          eave + rise / 2,
          plot.z + (side * plot.d) / 4,
          0.105,
          0.17,
          length + 0.4,
          0x583b27,
          wood,
          side * pitch,
        )
      for (let j = 0; j < rows; j++) {
        const t = (j + 0.5) / rows
        for (let i = 0; i < sections; i++) {
          if (
            damaged &&
            side === -1 &&
            i >= 2 &&
            i < sections - 1 &&
            j >= 1 &&
            j <= 4 &&
            !(i === 2 && j === 1)
          )
            continue
          board(
            plot.x + width * (i + 0.5 - sections / 2),
            eave + rise * (1 - t) + 0.095,
            plot.z + (side * t * plot.d) / 2,
            width + 0.02,
            0.095,
            length / rows + 0.11,
            plot === shed &&
              !damaged &&
              side === -1 &&
              i >= 2 &&
              i < sections - 1 &&
              j >= 1 &&
              j <= 4
              ? i % 2
                ? 0x957347
                : 0xa17f51
              : j % 2
                ? 0x564437
                : 0x735d48,
            wood,
            side * pitch,
          )
        }
      }
      for (let y = 0.075; y < rise; y += 0.15)
        board(
          plot.x + (side * plot.w) / 2,
          eave + y,
          plot.z,
          0.18,
          0.16,
          plot.d * (1 - y / rise),
          0x725238,
        )
    }
    board(
      plot.x,
      eave + rise + 0.133,
      plot.z,
      plot.w + 0.63,
      0.17,
      0.19,
      0x503b2d,
    )
  }
  roof(house, floor, false)

  board(chest.x, floor + 0.22, chest.z, chest.w, 0.44, chest.d, 0x855836)
  board(
    chest.x,
    floor + 0.49,
    chest.z,
    chest.w + 0.055,
    0.1,
    chest.d + 0.075,
    0xa87b4c,
  )
  for (const x of [chest.x - 0.35, chest.x + 0.35])
    board(x, floor + 0.49, chest.z, 0.078, 0.112, chest.d + 0.086, 0x3d4542)
  board(
    chest.x,
    floor + 0.32,
    chest.z - chest.d / 2 - 0.023,
    0.13,
    0.17,
    0.043,
    0x424943,
  )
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
  const courses = Math.ceil(shed.h / 0.185)
  const course = shed.h / courses
  for (let row = 0; row < courses; row++) {
    const y = shedY + (row + 0.5) * course
    for (const side of [-1, 1])
      add(
        wallLog(
          shed.x + (side * shed.w) / 2,
          y,
          shed.z,
          0.18,
          course * 1.04,
          shed.d + 0.18,
        ),
        0x79563b,
        wood,
      )
    add(
      wallLog(
        shed.x,
        y,
        shed.z + shed.d / 2,
        shed.w + 0.27,
        course * 1.04,
        0.18,
      ),
      0x75543b,
      wood,
    )
  }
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
  board(house.x - 1.92, floor + 1.2, house.z + 0.72, 0.15, 0.13, 0.14, 0x44372b)
  board(house.x - 2.36, floor + 1.14, house.z + 0.72, 1.08, 0.08, 0.1, 0x5d422d)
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
    for (let i = 0; i < 5; i++) {
      const x = house.x + side * (1.08 + i * 0.413)
      const bottom = Math.min(floor - 0.15, land.height(x, front - 0.2) - 0.08)
      const cap = floor + 0.067 + rng() * 0.06
      board(
        x,
        (cap + bottom) / 2,
        front - 0.09,
        0.41,
        cap - bottom,
        0.245 + rng() * 0.055,
        0x665f52,
        rubble,
      )
    }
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
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 4 - row; i++)
      add(
        new T.CylinderGeometry(0.099, 0.122, timberPile.w - 0.18 * rng(), 8)
          .rotateZ(Math.PI / 2)
          .translate(
            timberPile.x,
            pileY + 0.07 + row * 0.16,
            timberPile.z + (i - (3 - row) / 2) * 0.181,
          ),
        row === 2 ? 0x8c683f : 0x644830,
        wood,
      )
  bake(logs)
  root.add(damaged, repaired, logs)
  repaired.visible = false

  // One local light keeps the storage chest readable under the roof.
  const lamp = new T.PointLight(0xffb781, 1.65, 3.95)
  lamp.position.set(house.x - 1.92, floor + 1.28, house.z + 0.72)
  const flame = new T.Mesh(
    new T.SphereGeometry(0.044, 7, 5),
    new T.MeshBasicMaterial({ color: new T.Color(1.7, 0.72, 0.19) }),
  )
  flame.position.copy(lamp.position)
  root.add(lamp, flame)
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
