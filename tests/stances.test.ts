import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { AnimationMixer, Group, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { loop, stanceAt, stances } from '../src/character/stances.ts'

async function rig(name: string) {
  const file = readFileSync('public/assets/characters/' + name + '.glb')
  const size = file.readUInt32LE(12)
  const json = JSON.parse(file.toString('utf8', 20, 20 + size))
  json.materials = json.materials.map(() => ({}))
  delete json.images
  delete json.textures
  const header = Buffer.from(JSON.stringify(json))
  file.fill(32, 20, 20 + size)
  header.copy(file, 20)
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(Uint8Array.from(file).buffer, '')
  const root = new Group()
  scene.rotation.y = Math.PI
  root.add(scene)
  root.updateMatrixWorld(true)
  return { root, scene }
}
const names = ['chieftain', 'wise-woman', 'guard', 'smith', 'shipwright', 'fisherman', 'merchant', 'farmer-woman', 'hunter', 'peasant']

for (const name of [...names.map((n) => 'npc-' + n), 'meshy-traveller-male'])
  test(name + ' stands still on both feet and keeps the hands outside the clothes', async () => {
    const { root, scene } = await rig(name)
    const bone = (n: string) => root.getObjectByName('mixamorig' + n)!
    const at = (n: string) => bone(n).getWorldPosition(new Vector3())
    const rest = { left: at('LeftFoot'), right: at('RightFoot'), head: at('Head') }
    const pose = bone('LeftArm').quaternion.clone()
    const clips = stances(scene)!
    assert.ok(clips)
    assert.ok(pose.equals(bone('LeftArm').quaternion), 'the model is left in its rest pose')
    assert.ok(scene.getObjectByProperty('isSkinnedMesh', true) instanceof SkinnedMesh)
    for (const [stance, clip] of clips) {
      assert.ok(clip.validate(), stance)
      const mixer = new AnimationMixer(scene)
      mixer.clipAction(clip).play()
      let first: Vector3[] | undefined
      let last = at('Head')
      for (let t = 0; t <= loop; t += 0.1) {
        mixer.setTime(t)
        root.updateMatrixWorld(true)
        const feet = [at('LeftFoot'), at('RightFoot')]
        first ??= feet
        feet.forEach((f, i) => {
          assert.ok(f.distanceTo(first![i]!) < 0.012, stance + ' foot slides')
          assert.ok(Math.abs(f.y - (i ? rest.right : rest.left).y) < 0.012, stance + ' foot off the ground')
        })
        const head = at('Head')
        // Upright, facing ahead and never twitching.
        assert.ok(Math.hypot(head.x - rest.head.x, head.z - rest.head.z) < 0.09, stance + ' leans')
        if (t) assert.ok(head.distanceTo(last) < 0.02, stance + ' jerks')
        last = head
        const [l, r] = [at('LeftHand'), at('RightHand')]
        assert.ok(l.distanceTo(r) > 0.05, stance + ' hands meet')
        if (stance === 'ease') assert.ok(l.x < -0.18 && r.x > 0.18 && l.y < 0.65 * head.y && r.y < 0.65 * head.y,
          [l.x, r.x, l.y / head.y, r.y / head.y].map((n) => n.toFixed(3)).join())
        if (stance === 'behind') assert.ok(l.z > 0.1 && r.z > 0.1)
        if (stance === 'belt' || stance === 'clasped' || stance === 'folded') assert.ok(l.z < -0.08 && r.z < -0.08)
        if (stance === 'beard') assert.ok(r.distanceTo(head) < 0.36)
        if (stance === 'shade') assert.ok(r.y > head.y)
      }
      mixer.stopAllAction()
      mixer.uncacheRoot(scene)
    }
  })

test('people vary what they do with their hands and come back to rest', () => {
  for (const role of ['guard', 'merchant', 'smith', 'farmer-woman']) {
    const seen = new Set<string>()
    let changes = 0
    let before = ''
    for (let t = 0; t < 240; t += 0.5) {
      const now = stanceAt(role, t, 3)
      seen.add(now)
      if (now !== before) changes++
      before = now
    }
    assert.ok(seen.has('ease') && seen.size >= 3, role)
    assert.ok(changes > 12 && changes < 50, role)
  }
  assert.notEqual(
    Array.from({ length: 40 }, (_, i) => stanceAt('guard', i * 3, 1)).join(),
    Array.from({ length: 40 }, (_, i) => stanceAt('guard', i * 3, 2)).join())
  assert.equal(stanceAt('somebody else', 5, 1), 'ease')
})
