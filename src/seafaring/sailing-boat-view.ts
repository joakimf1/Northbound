import * as T from 'three'
import { clinkerHull } from './clinker-hull.ts'
import { swellAt } from '../world/waves.ts'
import { surface } from '../world/grain.ts'
import { exposed } from '../world/weather.ts'

// East berth. The fishing skiff uses the west side of the same pier.
const berth = { x: 2.63, z: -3.73 }
const yardHeight = 3.8
const sailWidth = 2.32
const sailDrop = 1.88

export function sailingBoatView(scene: T.Scene) {
  const boat = new T.Group()
  boat.name = 'Ravnhavn sailing boat'
  const hull = clinkerHull()
  hull.scale.set(1.34, 1.38, 1.45)
  boat.add(hull)
  scene.add(boat)

  const timber = new T.MeshStandardMaterial({
    ...surface('wood'),
    color: 0x7e5b39,
    roughness: 0.83,
  })
  exposed(timber, { absorption: 0.55, wetRoughness: 0.36 })
  const hemp = new T.MeshStandardMaterial({ color: 0x8a7353, roughness: 1 })
  function member(
    from: T.Vector3,
    to: T.Vector3,
    radius: number,
    material: T.Material,
    tip = radius,
  ) {
    const mesh = new T.Mesh(new T.CylinderGeometry(tip, radius, 1, 8), material)
    span(mesh, from, to)
    mesh.castShadow = material === timber
    boat.add(mesh)
  }

  const point = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
  const masthead = point(0, 4.08, 0)
  member(point(0, 0.08, 0), masthead, 0.076, timber, 0.042)
  member(point(-1.28, yardHeight, 0.09), point(1.28, yardHeight, 0.09), 0.035, timber)
  member(masthead, point(0, 0.77, -2.32), 0.013, hemp)
  for (const side of [-1, 1]) {
    member(masthead, point(side * 0.78, 0.49, 0.64), 0.012, hemp)
    member(point(side * 1.16, yardHeight - sailDrop + 0.14, 0.2),
      point(side * 0.67, 0.49, 1.24), 0.009, hemp)
  }
  // The side-mounted steering oar rests against the aft rail.
  member(point(0.19, 1.02, 1.58), point(0.91, 0.12, 2.16), 0.027, timber)
  const blade = new T.Mesh(new T.BoxGeometry(0.085, 0.55, 0.21), timber)
  blade.position.set(0.95, 0.07, 2.19)
  blade.rotation.z = 0.5
  blade.rotation.x = -0.48
  blade.castShadow = true
  boat.add(blade)

  const cloth = new T.PlaneGeometry(sailWidth, sailDrop, 36, 20)
  const positions = cloth.attributes.position!
  const colors = new Float32Array(positions.count * 3)
  const flax = new T.Color(0xcfbd95)
  const madder = new T.Color(0x9b4a37)
  const tint = new T.Color()
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i)
    const panel = Math.round((x / sailWidth) * 6)
    const seam = Math.abs((x / sailWidth) * 6 - panel) < 0.02
    tint.copy(Math.abs(panel) % 2 ? madder : flax)
    tint.multiplyScalar(seam ? 0.82 : 0.96 + 0.04 * Math.cos(x * 18))
    tint.toArray(colors, i * 3)
  }
  cloth.setAttribute('color', new T.BufferAttribute(colors, 3))
  const sail = new T.Mesh(cloth, new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 1,
  }))
  sail.castShadow = true
  boat.add(sail)

  const tie = new T.Mesh(new T.CylinderGeometry(0.019, 0.019, 1, 8), hemp)
  scene.add(tie)
  const pierPost = point(1.36, 1.25, -5.6)
  const bow = point(0, 0.78, -2.38)
  const end = new T.Vector3()
  return {
    update(time: number, wind: number, visible: boolean) {
      boat.visible = tie.visible = visible
      if (!visible) return
      const wet = (x: number, z: number) => swellAt(x, z, time, wind)
      const { x, z } = berth
      boat.position.set(x, wet(x, z) + 0.025, z)
      boat.rotation.set(
        Math.atan2(wet(x, z - 1.8) - wet(x, z + 1.8), 3.6),
        0,
        Math.atan2(wet(x + 0.7, z) - wet(x - 0.7, z), 1.4),
      )
      end.copy(bow)
      boat.localToWorld(end)
      span(tie, pierPost, end)

      const stride = 37
      for (let i = 0; i < positions.count; i++) {
        const u = ((i % stride) / (stride - 1)) * 2 - 1
        const v = Math.floor(i / stride) / 20
        const belly = Math.max(0, 1 - u * u) * Math.sin(Math.PI * v * 0.8)
        positions.setXYZ(
          i,
          u * sailWidth / 2,
          yardHeight - v * (sailDrop - 0.14 * u * u),
          0.09 + v * 0.11 + belly * (0.22 + wind * 0.09 + 0.05 * Math.sin(v * 6 - time * 4)),
        )
      }
      positions.needsUpdate = true
      cloth.computeVertexNormals()
    },
  }
}

const up = new T.Vector3(0, 1, 0)
const direction = new T.Vector3()
function span(mesh: T.Mesh, from: T.Vector3, to: T.Vector3) {
  direction.subVectors(to, from)
  mesh.scale.y = direction.length()
  mesh.position.copy(from).lerp(to, 0.5)
  mesh.quaternion.setFromUnitVectors(up, direction.normalize())
}
