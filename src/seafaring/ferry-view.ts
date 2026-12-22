import * as T from 'three'
import { clinkerHull } from './clinker-hull.ts'
import { swellAt } from '../world/waves.ts'
import { surface } from '../world/grain.ts'
import { Models } from '../assets/models.ts'
import { characterUrl } from '../character/character-files.ts'
import type { BoatPose } from './sailing-trip.ts'

export function ferryView(scene: T.Scene) {
  const boat = new T.Group()
  boat.name = 'East Landing ferry'
  const hull = clinkerHull()
  hull.scale.set(1.41, 1.4, 1.47)
  boat.add(hull)
  scene.add(boat)
  const wood = new T.MeshStandardMaterial({ ...surface('wood'), color: 0x786148 })
  const crate = new T.Mesh(new T.BoxGeometry(0.46, 0.37, 0.44), wood)
  crate.position.set(0.39, 0.25, 0.43)
  boat.add(crate)
  const pilot = new T.Group()
  pilot.position.set(0.02, 0.17, 1.03)
  boat.add(pilot)
  const sweep = new T.Mesh(new T.CylinderGeometry(0.022, 0.029, 2.65, 8), wood)
  sweep.rotation.set(1.28, 0, 0.19)
  sweep.position.set(0.43, 0.55, 1.15)
  boat.add(sweep)
  const models = new Models(new Map([[
    'ferryman',
    { url: characterUrl('npc-fisherman.glb'), metersPerUnit: 1, attribution: 'Northbound resident model' },
  ]]))
  let mixer: T.AnimationMixer | undefined
  void models.instantiate('ferryman').then(({ root, clips }) => {
    pilot.add(root)
    const idle = clips.find(({ name }) => name.startsWith('Idle'))
    if (idle) {
      mixer = new T.AnimationMixer(root)
      mixer.clipAction(idle).play()
    }
  }).catch((error: unknown) => console.warn('Ferry pilot model unavailable', error))

  const rider = { x: 0, y: 0, z: 0, yaw: 0 }
  const foot = new T.Vector3()
  return {
    rider,
    update({ x, z, yaw }: BoatPose, time: number, wind: number, visible: boolean, dt: number) {
      boat.visible = visible
      if (!visible) return
      const wet = (localX: number, localZ: number) =>
        swellAt(x + localX * Math.cos(yaw) + localZ * Math.sin(yaw),
          z - localX * Math.sin(yaw) + localZ * Math.cos(yaw), time, wind)
      boat.position.set(x, wet(0, 0) + 0.045, z)
      boat.rotation.set(
        Math.atan2(wet(0, -1.55) - wet(0, 1.55), 3.1),
        yaw,
        Math.atan2(wet(0.76, 0) - wet(-0.76, 0), 1.52),
        'YXZ',
      )
      boat.localToWorld(foot.set(0.17, 0.16, -0.72))
      rider.x = foot.x
      rider.y = foot.y
      rider.z = foot.z
      rider.yaw = yaw
      mixer?.update(dt)
    },
  }
}
