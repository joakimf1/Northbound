import { tileSeed } from './litter.ts'

import { reserved } from './hrafnfjord.ts'
import { routeDistance } from './routes.ts'
import { forestFloor } from './forest-floor.ts'
import { vegetationWind } from './vegetation-wind.ts'
import * as T from 'three'
import { random, creek, trail, uprightness } from './cove.ts'
import { fireweed, mushrooms } from './forest-plants.ts'
import { stone } from './fjord-forms.ts'
import { regionHeight, type Tile } from './region.ts'
import { fellCover, habitat, spring } from './ecology.ts'
import { fern, fernLeaves } from './understory.ts'
import { exposed } from './weather.ts'

export function wilds() {
  const foliage = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  })
  const frond = fern(),
    fronds = fernLeaves(0.25)
  const floorPlants = foliage.clone()
  vegetationWind(floorPlants, 0.25)
  const fungus = mushrooms(), bloom = fireweed()
  const pebble = stone(3, false, 1), gravel = new T.MeshStandardMaterial({ color: 0x7c766a, roughness: 0.94 })
  exposed(gravel, { rock: true })
  const dressFloor = forestFloor()
  return (tile: Tile, group: T.Group) => {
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
        const steep = (i % 14 === 0 || i % 38 === 0) && uprightness(regionHeight, x, z) < 0.76
        if (i % 14 === 0) {
          if (kind === 'grove' || kind === 'marsh') {
            for (let j = 0; j < 3; j++) {
              const angle = j * 2.4 + x
              const px = x + Math.cos(angle) * j * 0.37
              const pz = z + Math.sin(angle) * j * 0.37
              if (
                reserved(px,pz) || uprightness(regionHeight,px,pz) < .76 ||
                Math.abs(px - trail(pz)) < 1.65 ||
                routeDistance(px, pz) < 1.4 ||
                (pz < spring && Math.abs(px - creek(pz)) < 1.9)
              )
                continue
              place(frond, px, regionHeight(px, pz), pz, size * (1 - j * 0.18))
            }
          } else {
            if (!steep) place(bloom, x, y, z, size)
          }
        }
        if (i % 38 === 0)
          for (let j = 0; j < 4; j++) {
            // Two clusters, a step apart; the other draws keep the sequence.
            const side = 0.1 * rng()
            if (j % 3 || steep) continue
            const px = x + 0.16 * j, pz = z + 4 * side
            if (reserved(px,pz) || routeDistance(px,pz)<1.1 || Math.abs(px-trail(pz))<1.28 || uprightness(regionHeight,px,pz)<.76) continue
            place(fungus, px, regionHeight(px, pz), pz, size * (1.2 - 0.12 * j))
          }
      }
      // Loose stones where the wind keeps the fell bare: mostly gravel, and
      // some as large as a fist or a head.
      const loose = random(tileSeed(tile) + 5)
      for (let i = 0; i < 700; i++) {
        const x = tile.positions[0]! + loose() * 50, z = tile.positions[2]! + loose() * 50,
          size = 0.022 + 0.15 * loose() ** 4, bare = 0.15 + 0.5 * loose()
        if (fellCover(x, z) > bare) continue
        const y = regionHeight(x, z)
        if (y < 93 || reserved(x, z) || routeDistance(x, z) < 1 || uprightness(regionHeight, x, z) < 0.76) continue
        place(pebble, x, y + 0.15 * size, z, size, 0.3 * Math.sin(i * 2.4), size * 0.7)
      }
    }
    let built = false
    const meshes: T.InstancedMesh[] = []
    function flush() {
      for (const [geo, list] of matrices) {
        const mesh = new T.InstancedMesh(
          geo,
          geo === fungus ? foliage : geo === frond ? fronds : geo === pebble ? gravel : floorPlants,
          list.length,
        )
        list.forEach((m, i) => mesh.setMatrixAt(i, m))
        mesh.receiveShadow = true
        mesh.layers.set(1)
        group.add(mesh)
        meshes.push(mesh)
      }
      matrices.clear()
    }
    return {
      update(d: number, ranges: { floor: number }) {
        if (!built && d < ranges.floor) {
          buildFloor()
          flush()
          built = true
        }
        if (deadwood) deadwood.visible = d < ranges.floor
        for (const m of meshes) m.visible = d < ranges.floor
      },
      dispose() {
        meshes.forEach((m) => m.dispose())
        deadwood?.children.forEach((mesh) =>
          (mesh as T.InstancedMesh).dispose(),
        )
      },
    }
  }
}
