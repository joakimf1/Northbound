import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { boardingMotion } from './boarding-motion.ts'
import { fishingGround, type fishingTrip } from './fishing.ts'
import { swellAt } from '../world/waves.ts'
import { project, surface } from '../world/grain.ts'
import { exposed } from '../world/weather.ts'

const halfLength = 1.75
export const seatHeight = 0.36

export function skiffView(scene: T.Scene) {
  const root = new T.Group()
  root.name = 'Ottar’s skiff'
  const wood = new T.MeshStandardMaterial({
    ...surface('wood'),
    vertexColors: true,
    side: T.DoubleSide,
    roughnessMap: null,
    roughness: 0.85,
  })
  exposed(wood, { absorption: 0.55, wetRoughness: 0.36, poolLight: 0.06 })
  const parts: T.BufferGeometry[] = []
  function plank(geometry: T.BufferGeometry, hex: number) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.deleteAttribute('uv') // Project the assembled hull as one surface.
    if (geometry !== g) geometry.dispose()
    const color = new T.Color(hex)
    const rgb = new Float32Array(g.attributes.position!.count * 3)
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    parts.push(g)
  }
  const stations = 24
  const width = (t: number) =>
    0.69 * Math.max(0, 1 - t ** 2) ** 0.67 * (1 + t * 0.065)
  const sheer = (t: number) => 0.38 + 0.23 * t ** 4 - 0.032 * t
  const sole = (t: number) => -0.22 + 0.42 * t ** 4
  // Five overlapping strakes per side. Each has a small proud lower lip.
  const profile = [0, 0.39, 0.66, 0.83, 0.935, 1]
  for (const side of [-1, 1]) {
    for (let row = 0; row < 5; row++) {
      const points: number[] = [],
        indices: number[] = []
      for (let i = 0; i <= stations; i++) {
        const t = (2 * i) / stations - 1
        const w = width(t)
        for (const upper of [0, 1]) {
          const step = row + upper
          const lip = row > 0 && !upper ? 0.022 * (w / 0.69) : 0
          points.push(
            side * (w * profile[step]! + lip),
            T.MathUtils.lerp(sole(t), sheer(t), step / 5) - lip,
            t * halfLength,
          )
        }
        if (i) {
          const j = 2 * i
          indices.push(j - 2, j - 1, j, j - 1, j + 1, j)
        }
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
      g.setIndex(side === 1 ? indices : indices.reverse())
      g.computeVertexNormals()
      plank(g, [0x443027, 0x65412c, 0x815537, 0x75452c, 0x8b633d][row]!)
    }
    const rail = Array.from({ length: stations + 1 }, (_, i) => {
      const t = (2 * i) / stations - 1
      return new T.Vector3(side * width(t), sheer(t), t * halfLength)
    })
    plank(
      new T.TubeGeometry(new T.CatmullRomCurve3(rail), 24, 0.036, 5, false),
      0x503424,
    )
  }
  // Floor, ribs and thwarts.
  for (let i = -2; i <= 2; i++)
    plank(
      new T.BoxGeometry(0.137, 0.045, 2.23 - Math.abs(i) * 0.19).translate(
        i * 0.142,
        0.035,
        0,
      ),
      0x846647,
    )
  for (const z of [-1.04, -0.57, 0.08, 0.57, 1.04]) {
    const t = z / halfLength
    const w = width(t)
    for (const side of [-1, 1]) {
      const path = new T.CatmullRomCurve3([
        new T.Vector3(0, 0.008, z),
        new T.Vector3(side * w * 0.69, 0.12, z),
        new T.Vector3(side * (w - 0.07), sheer(t) - 0.02, z),
      ])
      plank(new T.TubeGeometry(path, 6, 0.027, 5, false), 0x64442d)
    }
  }
  for (const z of [-0.86, -0.21, 0.94])
    plank(
      new T.BoxGeometry(width(z / halfLength) * 1.84, 0.065, 0.28).translate(
        0,
        seatHeight - 0.0325,
        z,
      ),
      0xa07950,
    )
  for (const end of [-1, 1]) {
    plank(
      new T.BoxGeometry(0.075, 0.46, 0.095)
        .rotateX(end * 0.27)
        .translate(0, 0.41, end * 1.7),
      0x4d3322,
    )
  }
  for (const side of [-1, 1])
    plank(
      new T.BoxGeometry(0.081, 0.15, 0.09).translate(side * 0.65, 0.433, 0.26),
      0x4b3528,
    )
  const hull = new T.Mesh(project(mergeGeometries(parts)!, true), wood)
  for (const g of parts) g.dispose()
  hull.castShadow = hull.receiveShadow = true
  root.add(hull)
  scene.add(root)

  const oarWood = new T.MeshStandardMaterial({
    color: 0xa98159,
    ...surface('wood'),
    roughness: 0.8,
  })
  const blade = new T.BoxGeometry(0.164, 0.043, 0.39).translate(0, 0, 1.59)
  const shaft = new T.CylinderGeometry(0.017, 0.024, 1.57, 8)
    .rotateX(Math.PI / 2)
    .translate(0, 0, 0.685)
  const oars = [-1, 1].map((side) => {
    const oar = new T.Group()
    const timber = new T.Mesh(mergeGeometries([shaft, blade])!, oarWood)
    timber.castShadow = true
    oar.add(timber)
    root.add(oar)
    return { side, oar }
  })
  const cork = new T.MeshStandardMaterial({ color: 0xb57843, roughness: 0.94 })
  const red = new T.MeshStandardMaterial({ color: 0xa83d2d, roughness: 0.78 })
  const buoy = new T.Group()
  buoy.add(
    new T.Mesh(new T.SphereGeometry(0.27, 12, 8).scale(1, 0.66, 1), cork),
    new T.Mesh(
      new T.CylinderGeometry(0.027, 0.038, 0.49, 7).translate(0, 0.29, 0),
      oarWood,
    ),
    new T.Mesh(
      new T.BoxGeometry(0.33, 0.17, 0.022).translate(0.156, 0.48, 0),
      red,
    ),
  )
  scene.add(buoy)
  const float = new T.Mesh(
    new T.SphereGeometry(0.065, 10, 8).scale(0.71, 1, 0.71),
    red,
  )
  const ripple = new T.Mesh(
    new T.RingGeometry(0.78, 1, 24).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0xe2edf1,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
      side: T.DoubleSide,
    }),
  )
  const linePoints = new T.Float32BufferAttribute(new Float32Array(6), 3)
  const cord = new T.Line(
    new T.BufferGeometry().setAttribute('position', linePoints),
    new T.LineBasicMaterial({
      color: 0xd0bd93,
      transparent: true,
      opacity: 0.78,
    }),
  )
  cord.frustumCulled = false
  for (const item of [float, ripple, cord]) item.layers.set(1)
  scene.add(float, ripple, cord)

  const grip = new T.Vector3(),
    lock = new T.Vector3(),
    axis = new T.Vector3(0, 0, 1)
  const rider = { x: 0, y: 0, z: 0, yaw: 0 }
  const origin = new T.Vector3()
  const handTargets = [new T.Vector3(), new T.Vector3()] as const
  const shaftAxes = [new T.Vector3(), new T.Vector3()] as const
  const laidDown = new T.Vector3(),
    laidRotation = new T.Quaternion()
  const shoreSide = new T.Vector3()
  const rowRotation = new T.Quaternion(),
    laidAxis = new T.Vector3(0, 0, -1)
  const lineHand = new T.Vector3()
  let letGo = 1,
    lineOut = 0
  const feet = [new T.Vector3(), new T.Vector3()] as const
  const right = new T.Vector3()
  const footRotation = new T.Quaternion()
  const aft = new T.Quaternion().setFromAxisAngle(
    new T.Vector3(0, 1, 0),
    Math.PI,
  )
  const floatPoint = new T.Vector3()
  let pull = 0
  return {
    rider,
    reset(aboard = false) {
      letGo = aboard ? 0 : 1
      lineOut = 0
    },
    get pull() {
      return pull
    },
    handTargets,
    shaftAxes,
    get onOars() {
      return 1 - T.MathUtils.smoothstep(letGo, 0.72, 1)
    },
    feet,
    right,
    footRotation,
    update(
      trip: ReturnType<typeof fishingTrip>,
      alpha: number,
      time: number,
      wind: number,
      visible: boolean,
      dt: number,
      motion: ReturnType<typeof boardingMotion>,
      handWeight: number,
    ) {
      const pose = motion.moor(trip.sample(alpha))
      const wet = (x: number, z: number) => swellAt(x, z, time, wind)
      const roll =
        (wet(pose.x + 0.58, pose.z) - wet(pose.x - 0.58, pose.z)) * 0.46
      const pitch =
        (wet(pose.x, pose.z - 1.2) - wet(pose.x, pose.z + 1.2)) * 0.43
      root.visible = buoy.visible = visible
      root.position.set(pose.x, wet(pose.x, pose.z) + 0.044, pose.z)
      root.rotation.set(pitch, pose.yaw, roll, 'YXZ')
      root.updateMatrixWorld(true)
      origin.set(0, 0, -0.21)
      root.localToWorld(origin)
      rider.x = origin.x
      rider.y = origin.y
      rider.z = origin.z
      rider.yaw = pose.yaw + Math.PI
      right.set(1, 0, 0).applyQuaternion(root.quaternion).negate()
      footRotation.copy(root.quaternion).multiply(aft)
      const fishing = trip.stage !== 'idle'
      const approach = (value: number, goal: number, duration: number) =>
        value + T.MathUtils.clamp(goal - value, -dt / duration, dt / duration)
      letGo = approach(letGo, 1 - (fishing ? 0 : handWeight), 0.34)
      const parked = T.MathUtils.smoothstep(letGo, 0, 0.93)
      lineOut = approach(
        lineOut,
        visible && trip.aboard && fishing && letGo > 0.61 ? 1 : 0,
        0.27,
      )
      pull = Math.sin(trip.stroke) * trip.effort
      for (const [i, { side, oar }] of oars.entries()) {
        const rise = Math.cos(trip.stroke) * trip.effort
        grip.set(
          side * (0.32 - 0.052 * pull),
          0.66 + 0.047 * rise,
          0.1 + 0.135 * pull,
        )
        lock.set(side * 0.66, 0.48, 0.28)
        lock.sub(grip).normalize()
        // Feather the inside oar along the hull until its blade clears the pier.
        const closeToPier =
          (1 - T.MathUtils.smoothstep(Math.abs(pose.x), 2.45, 3.45)) *
          T.MathUtils.smoothstep(pose.z, -7.8, -6.1)
        if (closeToPier > 0) {
          const towardPier = T.MathUtils.smoothstep(
            side * Math.cos(pose.yaw),
            0.06,
            0.45,
          )
          shoreSide.set(side * 0.075, 0.018, -1).normalize()
          lock.lerp(shoreSide, closeToPier * towardPier).normalize()
        }
        rowRotation.setFromUnitVectors(axis, lock)
        laidDown.set(side * 0.46, 0.48, 0.32)
        laidRotation.setFromUnitVectors(axis, laidAxis)
        oar.position.copy(grip).lerp(laidDown, parked)
        oar.position.y += 0.08 * Math.sin(Math.PI * parked)
        oar.quaternion.copy(rowRotation.slerp(laidRotation, parked))
        shaftAxes[i]!.set(0, 0, i === 1 ? -1 : 1)
          .applyQuaternion(oar.quaternion)
          .transformDirection(root.matrixWorld)
        handTargets[i]!.copy(oar.position)
        const released = T.MathUtils.smoothstep(letGo, 0.67, 1)
        lineHand.set(
          side * 0.24,
          0.61 + 0.16 * lineOut,
          i === 0 ? 0.09 : 0.13 + 0.1 * lineOut,
        )
        handTargets[i]!.lerp(lineHand, released)
        root.localToWorld(handTargets[i]!)
        root.localToWorld(feet[i]!.set(side * 0.19, 0.148, 0.46))
      }
      buoy.position.set(
        fishingGround.x,
        wet(fishingGround.x, fishingGround.z),
        fishingGround.z,
      )
      buoy.rotation.z = 0.16 * Math.sin(time * 2.1)
      const cast = visible && lineOut > 0.035
      float.visible = cord.visible = cast
      ripple.visible = cast && lineOut > 0.9 && trip.stage === 'bite'
      if (cast) {
        const castDistance = T.MathUtils.smoothstep(lineOut, 0, 1)
        floatPoint.set(
          0.27 + 0.96 * castDistance,
          0,
          0.26 + 1.79 * castDistance,
        )
        root.localToWorld(floatPoint)
        floatPoint.y =
          T.MathUtils.lerp(
            handTargets[1].y,
            wet(floatPoint.x, floatPoint.z) + 0.035,
            castDistance,
          ) +
          0.24 * Math.sin(Math.PI * castDistance)
        if (ripple.visible)
          floatPoint.y -= 0.065 * (0.5 + 0.5 * Math.sin(time * 15))
        float.position.copy(floatPoint)
        ripple.position.set(
          floatPoint.x,
          wet(floatPoint.x, floatPoint.z) + 0.019,
          floatPoint.z,
        )
        ripple.scale.setScalar(0.13 + 0.15 * ((time * 2) % 1))
        linePoints.setXYZ(
          0,
          handTargets[1].x,
          handTargets[1].y,
          handTargets[1].z,
        )
        linePoints.setXYZ(1, floatPoint.x, floatPoint.y, floatPoint.z)
        linePoints.needsUpdate = true
      }
    },
  }
}
