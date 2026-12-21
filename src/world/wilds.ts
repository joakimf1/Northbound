import { tileSeed } from './litter.ts'
import { birchBark, birchSpray } from './birch.ts'

import { reserved } from './hrafnfjord.ts'
import { routeDistance } from './routes.ts'
import { forestFloor } from './forest-floor.ts'
import { vegetationWind, vegetationDepth } from './vegetation-wind.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random, creek, trail } from './cove.ts'
import { regionHeight, type Tile } from './region.ts'
import { habitat, spring } from './ecology.ts'
import { fern } from './understory.ts'
import type { Parts } from './tree-cards.ts'

function paint(g: T.BufferGeometry, c: number) {
  const tone = new T.Color(c),
    rgb = []
  for (let i = 0; i < g.attributes.position!.count; i++)
    rgb.push(...tone.toArray())
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  return g
}
function deciduous(far = false) {
  const parts = [],
    rng = random(418)
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4,
      h = 0.4 + i * 0.037,
      r = 0.155 * (1 - i / 21)
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r
    const dir = new T.Vector3(x, 0.14, z)
    if (!far) {
      const limb = new T.CylinderGeometry(.003,.009,dir.length(),5,1,true)
        .applyQuaternion(new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0,1,0),dir.normalize()))
        .translate(x/2,h+.07,z/2)
      const uv = limb.attributes.uv!
      for (let j=0;j<uv.count;j++) uv.setXY(j,.03,.97)
      parts.push(paint(limb,0x655744))
    }
    const tint = rng()>.5 ? 0x91a964 : 0x6d894c
    // Keep the same two crossing sprays at distance. A third, flatter
    // layer fills in views down through the canopy at close range.
    for (let k=0;k<(far ? 2 : 3);k++) {
      const spray = new T.PlaneGeometry(.33,.278)
        .rotateX(k===2 ? -1.14 : -.32)
        .rotateZ(.29*Math.sin(i*3+k))
        .rotateY(a+k*1.57)
        .translate(x,h+.14,z)
      const uv = spray.attributes.uv!
      for (let j=0;j<uv.count;j++) uv.setX(j,.065+.935*uv.getX(j))
      parts.push(paint(spray,tint))
    }
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
}
function tuft() {
  const p = [],
    rgb = [],
    rng = random(72)
  for (let i = 0; i < 38; i++) {
    const a = rng() * 6.28,
      x = Math.sin(a) * rng() * 0.24,
      z = Math.cos(a) * rng() * 0.24
    p.push(
      x - 0.014,
      -0.04,
      z,
      x + 0.014,
      -0.04,
      z + 0.012,
      x * 1.43,
      0.08 + rng() * 0.21,
      z * 1.43,
    )
    rgb.push(0.13, 0.18, 0.04, 0.1, 0.14, 0.02, 0.57, 0.63, 0.2)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.computeVertexNormals()
  return g
}
export function wilds() {
  const foliage = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  })
  const bark = new T.MeshLambertMaterial({ map: birchBark() })
  const leafy = deciduous(),
    sparse = deciduous(true),
    grass = tuft(),
    frond = fern()
  const canopy = foliage.clone(),
    floorPlants = foliage.clone()
  canopy.map = birchSpray()
  canopy.alphaTest = .34
  const leafDepth = vegetationDepth(.044, canopy.map)
  vegetationWind(bark, 0.044)
  vegetationWind(canopy, 0.044)
  vegetationWind(floorPlants, 0.25)
  const treeDepth = vegetationDepth(0.044)
  const stem = new T.CylinderGeometry(0.003, 0.02, 1, 8).translate(0, 0.48, 0)
  const fungus = mergeGeometries([
    paint(
      new T.CylinderGeometry(0.014, 0.021, 0.1, 6).translate(0, 0.05, 0),
      0xe9d8af,
    ),
    paint(
      new T.SphereGeometry(0.064, 8, 5)
        .scale(1, 0.55, 1)
        .translate(0, 0.105, 0),
      0xb64a24,
    ),
  ])
  const dressFloor = forestFloor()
  const bloom = mergeGeometries(
    Array.from({ length: 15 }, (_, i) =>
      paint(
        new T.SphereGeometry(0.04, 4, 3)
          .scale(1, 2, 1)
          .translate(
            Math.cos(i * 2.4) * 0.16,
            0.12 + i * 0.009,
            Math.sin(i * 2.4) * 0.16,
          ),
        i % 2 ? 0x974b73 : 0xc783a1,
      ),
    ),
  )
  const birch: Parts = [
    [leafy, canopy],
    [stem, bark],
  ]
  return Object.assign((tile: Tile, group: T.Group) => {
    const rng = random(123 + tile.positions[0]! * 17 + tile.positions[2]! * 53)
    const matrices = new Map<T.BufferGeometry, T.Matrix4[]>()
    const dummy = new T.Object3D()
    function place(
      g: T.BufferGeometry,
      x: number,
      y: number,
      z: number,
      size: number,
      tilt = 0,
      length = size,
    ) {
      dummy.position.set(x, y, z)
      dummy.rotation.set(0, x * 27 + z, tilt, 'YXZ')
      dummy.scale.set(size, length, size)
      dummy.updateMatrix()
      if (!matrices.has(g)) matrices.set(g, [])
      matrices.get(g)!.push(dummy.matrix.clone())
    }
    const conifers = tile.trees.filter(({ x, y, z, size }) => {
      const kind = habitat(x, z, y)
      if (kind === 'grove' || kind === 'marsh') {
        place(stem, x, y - 0.22, z, size)
        place(leafy, x, y - 0.22, z, size)
        return false
      }
      return true
    })
    let deadwood: T.Group | undefined
    const buildFloor = () => {
      deadwood = dressFloor(
        tile.trees,
        regionHeight,
        tileSeed(tile),
      )
      group.add(deadwood)
      for (let i = 0; i < 430; i++) {
        const x = tile.positions[0]! + rng() * 50,
          z = tile.positions[2]! + rng() * 50
        if (
          reserved(x,z) || Math.abs(x - trail(z)) < 1.28 ||
          routeDistance(x, z) < 1.1 ||
          (z < spring && Math.abs(x - creek(z)) < 1.85)
        )
          continue
        const y = regionHeight(x, z)
        if (y < 0.32 || y > 110) continue
        const kind = habitat(x, z, y)
        const size = 0.55 + rng() * 0.7
        place(grass, x, y, z, kind === 'marsh' ? size * 1.55 : size)
        if (i % 14 === 0) {
          if (kind === 'grove' || kind === 'marsh') {
            for (let j = 0; j < 3; j++) {
              const angle = j * 2.4 + x
              const px = x + Math.cos(angle) * j * 0.37
              const pz = z + Math.sin(angle) * j * 0.37
              if (
                Math.abs(px - trail(pz)) < 1.65 ||
                routeDistance(px, pz) < 1.4 ||
                (pz < spring && Math.abs(px - creek(pz)) < 1.9)
              )
                continue
              place(frond, px, regionHeight(px, pz), pz, size * (1 - j * 0.18))
            }
          } else {
            place(bloom, x, y, z, size)
          }
        }
        if (i % 38 === 0)
          for (let j = 0; j < 4; j++)
            place(fungus, x + 0.09 * j, y, z + 0.1 * rng(), size)
      }
    }
    let built = false
    const meshes: T.InstancedMesh[] = []
    function flush() {
      for (const [geo, list] of matrices) {
        const mesh = new T.InstancedMesh(
          geo,
          geo === stem
            ? bark
            : geo === leafy
              ? canopy
              : geo === fungus
                ? foliage
                : floorPlants,
          list.length,
        )
        list.forEach((m, i) => mesh.setMatrixAt(i, m))
        if (geo === stem) mesh.customDepthMaterial = treeDepth
        if (geo === leafy) mesh.customDepthMaterial = leafDepth
        mesh.receiveShadow = true
        if (geo !== leafy && geo !== stem) mesh.layers.set(1)
        group.add(mesh)
        meshes.push(mesh)
      }
      matrices.clear()
    }
    flush()
    return {
      conifers,
      update(d: number, ranges: { fine: number; floor: number; forest: number }) {
        if (!built && d < ranges.floor) {
          buildFloor()
          flush()
          built = true
        }
        if (deadwood) deadwood.visible = d < ranges.floor
        for (const m of meshes) {
          if (m.geometry === leafy || m.geometry === sparse) {
            const next = d < ranges.fine ? leafy : sparse
            if (m.geometry !== next) {
              m.geometry = next
              m.boundingSphere = null
            }
          }
          const tree = m.geometry === stem || m.geometry === leafy || m.geometry === sparse
          m.visible = d < (tree ? ranges.forest : ranges.floor)
          m.castShadow = tree && d < ranges.floor
        }
      },
      dispose() {
        meshes.forEach((m) => m.dispose())
        deadwood?.children.forEach((mesh) =>
          (mesh as T.InstancedMesh).dispose(),
        )
      },
    }
  }, { birch })
}

// Stone waymarkers and a broken arch above the falls.
export function markers() {
  const rng = random(81),
    parts: T.BufferGeometry[] = []
  for (const z of [173, 218, 249, 316, 408, 525]) {
    const x = trail(z) + 3.2,
      y = regionHeight(x, z)
    for (let i = 0; i < 6; i++) {
      const r = 0.58 - 0.07 * i
      parts.push(
        paint(
          new T.IcosahedronGeometry(r, 1)
            .scale(1, 0.45, 0.9)
            .rotateY(rng() * 6)
            .translate(x + 0.1 * rng(), y + i * (0.42 - 0.028 * i), z),
          i === 5 ? 0xe2c38c : 0x79766b,
        ),
      )
    }
  }
  const x = -5,
    z = 242,
    y = regionHeight(x, z)
  for (const s of [-1, 1])
    for (let i = 0; i < 8; i++) {
      parts.push(
        paint(
          new T.BoxGeometry(0.92, 0.49, 0.94)
            .rotateY(rng() * 0.11)
            .translate(x + s * 1.8, y + i * 0.5 - 0.65, z),
          0x817463,
        ),
      )
    }
  for (let i = 0; i < 15; i++) {
    const a = ((i + 0.5) * Math.PI) / 15
    parts.push(
      paint(
        new T.BoxGeometry(0.78, 0.37, 0.92)
          .rotateZ(a)
          .translate(x + 1.8 * Math.cos(a), y + 3.1 + 1.8 * Math.sin(a), z),
        0x91846e,
      ),
    )
  }
  const mesh = new T.Mesh(
    mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 }),
  )
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
