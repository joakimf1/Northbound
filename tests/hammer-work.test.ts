import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { AnimationMixer, Group, Quaternion, Vector3 } from 'three'
import { benches } from '../src/character/benches.ts'
import { liftAt, toFace, toHead } from '../src/character/hammer-work.ts'
import { plantedTime, workMotion } from '../src/character/work-motion.ts'
import { locals } from '../src/world/outpost-roster.ts'
import { bodyOf } from './support/bodies.ts'

const at = (name: string) => locals.find((l) => l.resident.name === name)!
const workers = [
  ['Torstein', 'npc-smith.glb', 'smith', benches.smith],
  ['Eirik', 'npc-shipwright.glb', 'shipwright', benches.shipwright],
  ['Stein', at('Stein').resident.file, 'smith', at('Stein').bench!],
  ['Dag', at('Dag').resident.file, 'shipwright', at('Dag').bench!],
] as const

for (const [name, file, trade, bench] of workers)
  test(name + ' strikes the work, with the shaft in the fist and the wrist straight', async () => {
    const { scene, animations } = await bodyOf(file)
    const root = new Group()
    root.rotation.y = 1.3
    root.scale.setScalar(1.02)
    scene.rotation.y = Math.PI
    root.add(scene)
    const mixer = new AnimationMixer(scene)
    mixer.clipAction(animations.find((a) => a.name === 'Idle')!).play()
    const layer = workMotion(root, trade, bench)!
    const bone = (n: string) => root.getObjectByName('mixamorig' + n)!
    const sample = { x: 0, z: 0, walking: false, hidden: false, seated: false, clipTime: 0, clip: 'Hammer' as const }
    const ship = trade === 'shipwright', turn = new Quaternion(), report = { bend: 0, left: 0, miss: 0 }
    let blows = 0, top = 0
    for (let i = 0; i < 240; i++) {
      layer.restore()
      sample.clipTime = i / 60
      mixer.setTime(plantedTime(sample.clipTime))
      root.updateMatrixWorld(true)
      const before = bone('RightHand').quaternion.clone()
      layer.update(sample, 1 / 60, false)
      root.updateMatrixWorld(true)
      if (i > 40) {
        const tool = root.getObjectByName(ship ? 'oak-mallet' : 'forge-hammer')!, held = root.getObjectByName(ship ? 'chisel' : 'forge-tongs')!
        assert.ok(tool.visible && held.visible)
        const face = tool.localToWorld(new Vector3(toHead, toFace[trade], 0)).applyQuaternion(root.quaternion.clone().invert())
        top = Math.max(top, face.y)
        if (liftAt(sample.clipTime, ship) === 0) {
          blows++
          // The blow lands on the bar, or on the end of the chisel.
          const end = bench.chisel ? new Vector3(...bench.chisel).normalize().multiplyScalar(0.21) : new Vector3(0, 0.015, 0)
          report.miss = Math.max(report.miss, face.distanceTo(end.add(new Vector3(...bench.at))))
        }
        for (const side of ['Right', 'Left'] as const) {
          const [elbow, wrist] = [bone(side + 'ForeArm'), bone(side + 'Hand')].map((b) => b.getWorldPosition(new Vector3())) as [Vector3, Vector3]
          const hand = new Vector3(0, 1, 0).applyQuaternion(bone(side + 'Hand').getWorldQuaternion(turn))
          const bend = (hand.angleTo(wrist.clone().sub(elbow)) * 180) / Math.PI
          if (side === 'Right') report.bend = Math.max(report.bend, bend)
          else report.left = Math.max(report.left, bend)
          // The head of the tool is on the thumb's side of the fist, the
          // struck end of a chisel on the other.
          const thumb = new Vector3(side === 'Right' ? -1 : 1, 0, 0).applyQuaternion(turn)
          const shaft = new Vector3(1, 0, 0).transformDirection((side === 'Right' ? tool : held).matrixWorld)
          if (side === 'Left' && ship) shaft.negate()
          assert.ok(shaft.dot(thumb) > 0.5, `${side} ${shaft.dot(thumb)}`)
        }
      }
      layer.restore()
      assert.ok(before.equals(bone('RightHand').quaternion))
    }
    assert.ok(blows > 6 && top > 1.35, `${blows} ${top}`)
    assert.ok(report.miss < 0.015, `misses by ${report.miss}`)
    assert.ok(report.bend < 48 && report.left < 42, JSON.stringify(report))
    layer.update({ ...sample, walking: true }, 1, false)
    assert.ok(!root.getObjectByName(ship ? 'oak-mallet' : 'forge-hammer')!.visible)
  })
