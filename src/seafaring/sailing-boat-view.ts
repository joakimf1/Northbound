import * as T from 'three'
import { clinkerHull, seatHeight } from './clinker-hull.ts'
import { swellAt } from '../world/waves.ts'
import { surface } from '../world/grain.ts'
import { exposed } from '../world/weather.ts'

import { oarGeometry } from './oar.ts'
import type { BoatPose, sailingTrip } from './sailing-trip.ts'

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
    return mesh
  }

  const point = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
  const masthead = point(0, 4.08, 0)
  member(point(0, 0.08, 0), masthead, 0.076, timber, 0.042)
  member(point(-1.28, yardHeight, 0.09), point(1.28, yardHeight, 0.09), 0.035, timber)
  member(masthead, point(0, 0.77, -2.32), 0.013, hemp)
  const sides = [-1, 1] as const
  const sheets = sides.map((side) => {
    member(masthead, point(side * 0.78, 0.49, 0.64), 0.012, hemp)
    const cleat = point(side * 0.67, 0.49, 1.24)
    return { cleat, rope: member(cleat, point(side * 1.16, 2.06, 0.2), 0.009, hemp) }
  })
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
  const eastPost = point(20.92, 1.02, -21)
  const bow = point(0, 0.78, -2.38)
  const end = new T.Vector3()
  const oarShape = oarGeometry()
  const oars = sides.map(() => {
    const oar = new T.Mesh(oarShape, timber)
    oar.castShadow = true
    boat.add(oar)
    return oar
  })
  const rider = { x: 0, y: 0, z: 0, yaw: 0 }
  const feet = [point(0, 0, 0), point(0, 0, 0)] as const
  const handTargets = [point(0, 0, 0), point(0, 0, 0)] as const
  const shaftAxes = [point(0, 0, 0), point(0, 0, 0)] as const
  const aft = new T.Quaternion().setFromAxisAngle(up, Math.PI)
  const right = point(0, 0, 0)
  const footRotation = new T.Quaternion()
  const fore = point(0, 0, 1)
  const lock = point(0, 0, 0)
  const corner = point(0, 0, 0)
  let hoist = 1
  let onOars = 0
  let deployed = 0
  let pull = 0
  return {
    rider,
    feet,
    handTargets,
    shaftAxes,
    right,
    footRotation,
    get onOars() { return onOars },
    get pull() { return pull },
    reset(raised = true) {
      hoist = raised ? 1 : 0
      onOars = deployed = 0
    },
    update(
      at: BoatPose,
      trip: ReturnType<typeof sailingTrip>,
      time: number,
      wind: number,
      visible: boolean,
      dt: number,
      gripWeight: number,
      docked: boolean,
    ) {
      boat.visible = visible
      tie.visible = visible && docked
      if (!visible) return
      const wet = (x: number, z: number) => swellAt(x, z, time, wind)
      const { x, z, yaw } = at
      const sin = Math.sin(yaw), cos = Math.cos(yaw)
      const along = (d: number) => wet(x + d * sin, z + d * cos)
      const across = (d: number) => wet(x + d * cos, z - d * sin)
      boat.position.set(x, wet(x, z) + 0.025, z)
      boat.rotation.set(
        Math.atan2(along(-1.8) - along(1.8), 3.6),
        yaw,
        Math.atan2(across(0.7) - across(-0.7), 1.4),
        'YXZ',
      )
      boat.updateMatrixWorld(true)
      if (tie.visible) {
        boat.localToWorld(end.copy(bow))
        span(tie, x > 10 ? eastPost : pierPost, end)
      }

      const wanted = docked || trip.sail ? 1 : 0
      hoist += T.MathUtils.clamp(wanted - hoist, -dt / 0.75, dt / 0.75)
      const drop = T.MathUtils.lerp(0.15, sailDrop, hoist)
      for (let i = 0; i < positions.count; i++) {
        const u = ((i % 37) / 36) * 2 - 1
        const v = Math.floor(i / 37) / 20
        const belly = (1 - u * u) * Math.sin(Math.PI * v * 0.8)
        positions.setXYZ(
          i,
          u * sailWidth / 2,
          yardHeight - v * (drop - 0.14 * hoist * u * u),
          0.09 + v * 0.11 * hoist +
            belly * hoist * (0.22 + wind * 0.09 + 0.05 * Math.sin(v * 6 - time * 4)),
        )
      }
      positions.needsUpdate = true
      cloth.computeVertexNormals()
      // Keep animated sail bounds valid across furling and raising.
      cloth.computeBoundingSphere()
      for (const [i, { cleat, rope }] of sheets.entries()) {
        corner.fromBufferAttribute(positions, i === 0 ? positions.count - 37 : positions.count - 1)
        span(rope, cleat, corner)
      }

      boat.localToWorld(end.set(0, seatHeight * (1.38 - 1), -0.21 * 1.45))
      Object.assign(rider, { x: end.x, y: end.y, z: end.z, yaw: yaw + Math.PI })
      footRotation.copy(boat.quaternion).multiply(aft)
      right.set(-1, 0, 0).applyQuaternion(boat.quaternion)
      const rowing = trip.sail ? 0 : gripWeight
      deployed += T.MathUtils.clamp(rowing - deployed, -dt / 0.35, dt / 0.35)
      onOars = trip.sail ? 0 : T.MathUtils.smoothstep(deployed, 0.65, 1)
      pull = Math.sin(trip.stroke) * trip.effort
      const rise = Math.cos(trip.stroke) * trip.effort
      for (const [i, side] of sides.entries()) {
        const oar = oars[i]!
        const hand = handTargets[i]!
        hand.set(side * 0.36, 0.79 + 0.06 * rise, 0.06 + pull * 0.17)
        lock.set(side * 0.87, 0.55, 0.28).sub(hand).normalize()
        // Keep the inboard blade clear of the pier during the first strokes.
        const nearPier = (1 - T.MathUtils.smoothstep(x, 2.85, 4.05)) *
          T.MathUtils.smoothstep(z, -8.3, -6.4)
        if (side * cos < -0.15) {
          lock.lerp(end.set(side * 0.08, 0.1, -1).normalize(), nearPier)
        }
        lock.lerp(end.set(0, 0, -1), 1 - deployed).normalize()
        oar.position.copy(hand).lerp(end.set(side * 0.56, 0.53, 0.6), 1 - deployed)
        oar.quaternion.setFromUnitVectors(fore, lock)
        shaftAxes[i]!.copy(lock).multiplyScalar(i === 1 ? -1 : 1).applyQuaternion(boat.quaternion)
        hand.lerp(end.set(side * 0.29, 0.6, 0.03), 1 - deployed)
        boat.localToWorld(hand)
        boat.localToWorld(feet[i]!.set(side * 0.22, 0.15, 0.49))
      }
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
