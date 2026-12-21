import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Bone, Euler, Vector3 } from 'three'
import { beastKind, beastNames, bones, parentOf, type Kind } from '../src/world/beast-kinds.ts'
import { gaits, pose, still, strideLength, type Pose } from '../src/world/beast-pose.ts'
import { birds } from '../src/world/bird-forms.ts'
import type { Skin } from '../src/world/beast-form.ts'

function sound(name: string, s: Skin, skinned = true) {
  const n = s.position.length / 3
  assert.ok(n > 40, name)
  for (const key of ['position', 'normal', 'color', 'coat'] as const) assert.ok(s[key].every(Number.isFinite), name + ' ' + key)
  assert.ok(s.index.every((i) => i < n), name + ' index')
  assert.ok(s.color.every((c) => c >= 0 && c <= 1), name + ' colour')
  if (!skinned) return
  for (let i = 0; i < n; i++) {
    const w = s.weights[i * 4]! + s.weights[i * 4 + 1]! + s.weights[i * 4 + 2]! + s.weights[i * 4 + 3]!
    assert.ok(Math.abs(w - 1) < 1e-4, name + ' weight ' + w)
    for (let c = 0; c < 4; c++) assert.ok(s.joints[i * 4 + c]! < bones.length)
  }
}

/** Walks the skeleton the way the renderer does; returns a point on a bone. */
function rig(kind: Kind) {
  const nodes = bones.map(() => new Bone())
  nodes.forEach((b, i) => {
    const p = kind.joints[bones[i]!], q = parentOf[i]! < 0 ? [0, 0, 0] : kind.joints[bones[parentOf[i]!]!]
    b.position.set(p[0] - q[0]!, p[1] - q[1]!, p[2] - q[2]!)
    b.rotation.order = 'YXZ'
    if (parentOf[i]! >= 0) nodes[parentOf[i]!]!.add(b)
  })
  const back = nodes[bones.indexOf('pelvis')]!, home = back.position.clone()
  return (p: Pose, bone: string, at: readonly number[]) => {
    nodes.forEach((b, i) => b.rotation.copy(new Euler(p.turn[i * 3], p.turn[i * 3 + 1], p.turn[i * 3 + 2], 'YXZ')))
    nodes[0]!.position.set(p.root[0], p.root[1], 0)
    back.position.set(home.x, home.y + p.carry[0], home.z + p.carry[1])
    nodes[0]!.updateMatrixWorld(true)
    const i = bones.indexOf(bone as (typeof bones)[number]), j = kind.joints[bones[i]!]
    return nodes[i]!.localToWorld(new Vector3(at[0]! - j[0], at[1]! - j[1], at[2]! - j[2]))
  }
}
const toes = ['foreL', 'foreR', 'hindL', 'hindR']

test('every animal has a sound skin near and far, and the far one is much lighter', () => {
  for (const name of beastNames) {
    const kind = beastKind(name)
    const far = kind.build(true)
    sound(name + ' far', far)
    assert.ok(far.index.length / 3 < 14000, name + ' ' + far.index.length / 3)
  }
  const near = beastKind('fox').build(false)
  sound('fox near', near)
  assert.ok(near.index.length > beastKind('fox').build(true).index.length * 2.5)
})

test('the birds are sound', () => {
  for (const [name, make] of Object.entries(birds))
    for (const [part, skin] of Object.entries(make())) sound(name + ' ' + part, skin as Skin, false)
})

test('a planted foot travels back exactly as fast as the animal goes forward', () => {
  for (const name of beastNames) {
    const kind = beastKind(name), { pace } = gaits(kind, 1)
    for (const speed of [pace * 0.8, kind.run * 1.6]) {
      const stride = strideLength(kind, speed), steps = 80
      const planted = [0, 0, 0, 0]
      let before: Pose['toes'] | undefined
      for (let i = 0; i <= steps; i++) {
        const now = pose(kind, still({ speed, phase: i / steps })).toes.map((t) => ({ ...t }))
        now.forEach((toe, f) => {
          assert.ok(toe.y > -0.02, `${name} ${toes[f]} below ground ${toe.y}`)
          if (!toe.planted) return
          planted[f]!++
          const old = before?.[f]
          // The bound of a hare pushes off with a folded foot; the rest never slide.
          if (old?.planted && kind.fast && name !== 'hare') {
            const slip = Math.abs(old.z - toe.z - stride / steps)
            assert.ok(slip < stride * 0.01, `${name} ${toes[f]} at ${speed.toFixed(1)} slips ${slip.toFixed(4)}`)
          }
        })
        before = now
      }
      assert.ok(planted.every((n) => n > steps * 0.1 && n < steps * 0.8), `${name} ${planted}`)
    }
  }
})

test('the legs reach the toes they are given, standing, walking and running', () => {
  for (const name of beastNames) {
    const kind = beastKind(name), at = rig(kind)
    for (const speed of [0, 1, kind.run * 1.5])
      for (let phase = 0; phase < 1; phase += 0.125) {
        const p = pose(kind, still({ speed, phase }))
        p.toes.forEach((toe, f) => {
          const leg = f < 2 ? kind.fore : kind.hind, side = f % 2 ? -1 : 1
          const drawn = at(p, toes[f]! + '.foot', [leg[4][0] * side, leg[4][1], leg[4][2]])
          const off = Math.hypot(drawn.y - toe.y - leg[4][1], drawn.z - toe.z)
          // A swinging foot may trail its path a little.
          assert.ok(off < (toe.planted ? 0.13 : 0.2) * kind.fore[0][1], `${name} ${toes[f]} v${speed} p${phase} off ${off.toFixed(3)}`)
        })
      }
  }
})

test('feet follow uneven ground', () => {
  const kind = beastKind('stag')
  const ground = (_: number, ahead: number) => ahead * 0.25
  const p = pose(kind, still({ ground }))
  for (const toe of p.toes) assert.ok(Math.abs(toe.y - ground(0, toe.z)) < 0.03)
  // The back tips with the hill: head up when facing uphill.
  assert.ok(p.turn[bones.indexOf('pelvis') * 3]! < -0.1)
})

test('feeding brings the mouth to the grass and lying down brings the belly to the ground', () => {
  for (const name of beastNames) {
    const kind = beastKind(name), at = rig(kind)
    const up = at(pose(kind, still()), 'head', kind.nose).y
    const down = at(pose(kind, still({ graze: 1 })), 'head', kind.nose).y
    assert.ok(down < up * 0.45 && down > -0.03 && down < 0.12, `${name} mouth at ${down.toFixed(3)}`)
    const lying = at(pose(kind, still({ lie: 1 })), 'spine', kind.joints.spine).y
    assert.ok(lying < kind.joints.spine[1] * 0.82, `${name} lies at ${lying.toFixed(2)}`)
  }
})

test('a shot animal ends on its side, just above the ground', () => {
  for (const name of beastNames) {
    const kind = beastKind(name), at = rig(kind)
    const spine = at(pose(kind, still({ fall: 1 })), 'spine', kind.joints.spine)
    assert.ok(spine.y > kind.girth * 0.4 && spine.y < kind.girth * 2.2, `${name} spine at ${spine.y.toFixed(2)}`)
  }
})
