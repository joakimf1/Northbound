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
    vertexColors: true,
  })
  const rubble = new T.MeshStandardMaterial({
    ...surface('rock'),
    vertexColors: true,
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
  const floor = land.height(house.x, house.z)
  for (const wall of houseWalls) {
    // Continuous dark backing closes gaps under the bevelled-looking timber courses.
    board(wall.x, floor + wall.h / 2, wall.z, wall.w, wall.h, wall.d, 0x433224)
    for (let y = 0.11; y < wall.h; y += 0.195)
      board(
        wall.x,
        floor + y,
        wall.z,
        wall.w + 0.032,
        0.198,
        wall.d + 0.066,
        0x846448,
      )
    board(
      wall.x,
      floor - 0.18,
      wall.z,
      wall.w + 0.095,
      0.44,
      wall.d + 0.11,
      0x615d51,
      rubble,
    )
  }
  for (const x of [house.x - 0.76, house.x + 0.76])
    board(x, floor + 1.15, house.z - house.d / 2, 0.19, 2.3, 0.23, 0x573b25)
  board(house.x, floor + 2.2, house.z - house.d / 2, 1.7, 0.22, 0.25, 0x8c633e)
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
            j % 2 ? 0x514139 : 0x67523f,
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
  for (const side of [-1, 1])
    for (let y = 0.095; y < shed.h; y += 0.185)
      board(
        shed.x + (side * shed.w) / 2,
        shedY + y,
        shed.z,
        0.18,
        0.19,
        shed.d,
        0x79563b,
      )
  for (let y = 0.095; y < shed.h; y += 0.185)
    board(shed.x, shedY + y, shed.z + shed.d / 2, shed.w, 0.19, 0.18, 0x75543b)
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
  const lamp = new T.PointLight(0xffaf66, 2.1, 4.3)
  lamp.position.set(house.x - 1.34, floor + 1.58, house.z - 0.42)
  const flame = new T.Mesh(
    new T.SphereGeometry(0.044, 7, 5),
    new T.MeshBasicMaterial({ color: new T.Color(1.7, 0.72, 0.19) }),
  )
  flame.position.copy(lamp.position)
  root.add(lamp, flame)
  return {
    root,
    update(roofFixed: boolean, hasTimber: boolean) {
      damaged.visible = !roofFixed
      repaired.visible = roofFixed
      logs.visible = hasTimber
    },
  }
}
