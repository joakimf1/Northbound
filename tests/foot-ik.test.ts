import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Bone, Group, Quaternion, Vector3 } from 'three'
import { footPlanter, solveTwoBone } from '../src/character/foot-ik.ts'

function leg(x = 0) {
  const root = new Group()
  const upper = new Bone(),
    lower = new Bone(),
    foot = new Bone()
  upper.position.set(x, 0.9, 0)
  lower.position.set(0, -0.44, 0.02)
  foot.position.set(0, -0.42, -0.02)
  root.add(upper)
  upper.add(lower)
  lower.add(foot)
  // A slightly bent knee, as in an animation pose.
  lower.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), -0.1)
  root.updateMatrixWorld(true)
  return { root, upper, lower, foot }
}
const at = (o: { getWorldPosition(v: Vector3): Vector3 }) =>
  o.getWorldPosition(new Vector3())

test('two-bone IK reaches a target and keeps bone lengths', () => {
  for (const goal of [
    new Vector3(0, 0.2, 0.1),
    new Vector3(0.1, 0.15, -0.2),
    new Vector3(-0.05, 0.3, 0.25),
  ]) {
    const l = leg()
    const footTurn = l.foot.getWorldQuaternion(new Quaternion())
    const thigh = at(l.lower).distanceTo(at(l.upper))
    const shin = at(l.foot).distanceTo(at(l.lower))
    solveTwoBone(l.upper, l.lower, l.foot, goal, new Vector3(1, 0, 0))
    assert.ok(at(l.foot).distanceTo(goal) < 1e-3, 'missed ' + goal.toArray())
    assert.ok(Math.abs(at(l.lower).distanceTo(at(l.upper)) - thigh) < 1e-6)
    assert.ok(Math.abs(at(l.foot).distanceTo(at(l.lower)) - shin) < 1e-6)
    // The foot keeps its world orientation.
    assert.ok(l.foot.getWorldQuaternion(new Quaternion()).angleTo(footTurn) < 1e-4)
  }
})

test('out of reach targets stretch the leg straight toward them', () => {
  const l = leg()
  const goal = new Vector3(0, -2, 0)
  solveTwoBone(l.upper, l.lower, l.foot, goal, new Vector3(1, 0, 0))
  const hip = at(l.upper)
  const dir = at(l.foot).sub(hip).normalize()
  assert.ok(dir.dot(goal.clone().sub(hip).normalize()) > 0.999)
})

test('planter drops the hips to the lower foot and lifts the other', () => {
  const model = new Group()
  const left = leg(-0.1),
    right = leg(0.1)
  model.add(left.root, right.root)
  const feet = [left, right].map(({ upper, lower, foot }) => ({
    upper,
    lower,
    foot,
  }))
  const restLeft = at(left.foot).y
  // A step: the ground under the right foot (x > 0) is 0.15 m lower.
  const floor = (x: number) => (x > 0 ? -0.15 : 0)
  const planter = footPlanter(model, feet)
  // The animation rewrites the pose every frame; do the same here.
  const bones = feet.flatMap((f) => [f.upper, f.lower, f.foot])
  const pose = bones.map((b) => b.quaternion.clone())
  for (let i = 0; i < 120; i++) {
    model.position.y = 0
    bones.forEach((b, j) => b.quaternion.copy(pose[j]!))
    planter.plant(floor, 0, new Vector3(1, 0, 0), 1 / 60, 1)
  }
  assert.ok(Math.abs(planter.drop + 0.15) < 0.01, 'hips ' + planter.drop)
  model.updateMatrixWorld(true)
  assert.ok(Math.abs(at(right.foot).y - (restLeft - 0.15)) < 0.01)
  assert.ok(Math.abs(at(left.foot).y - restLeft) < 0.01)
})

test('a sole tilts on a ramp and stays level beside a stair riser', () => {
  const tilt = (floor: (x: number) => number) => {
    const l = leg()
    const initial = l.foot.getWorldQuaternion(new Quaternion())
    footPlanter(l.root, [l]).plant(floor, 0, new Vector3(1, 0, 0), .2, 1)
    return initial.angleTo(l.foot.getWorldQuaternion(new Quaternion()))
  }
  assert.ok(tilt(x => x * .3) > .25)
  assert.ok(tilt(x => x > .06 ? .16 : 0) < .001)
})

test('a low foot holds through small drift and releases after leaving IK', () => {
  const l = leg()
  const planter = footPlanter(l.root, [l])
  const bones = [l.upper, l.lower, l.foot]
  const pose = bones.map(b => b.quaternion.clone())
  function step(x: number) {
    l.root.position.x = x
    bones.forEach((b, i) => b.quaternion.copy(pose[i]!))
    planter.plant(() => 0, 0, new Vector3(1, 0, 0), 1 / 60, 1)
    return at(l.foot).x
  }
  step(0)
  assert.ok(Math.abs(step(.02)) < .001)
  planter.reset()
  assert.ok(Math.abs(step(.02) - .02) < .001)
  assert.ok(Math.abs(step(2) - 2) < .001)
})

test('small animation drift across a step keeps the planted foot on its tread', () => {
  const l = leg()
  const planter = footPlanter(l.root, [l])
  const floor = (x: number) => x > .01 ? -.16 : 0
  planter.plant(floor, 0, new Vector3(1, 0, 0), 1 / 60, 1)
  l.root.position.x = .02
  planter.plant(floor, 0, new Vector3(1, 0, 0), 1 / 60, 1)
  assert.equal(planter.drop, 0)
  assert.ok(Math.abs(at(l.foot).x) < .001)
})

test('the swinging boot lifts before the toe reaches the next tread',()=>{
  function height(speed:number) {
    const l=leg()
    l.foot.position.y+=.155
    const planter=footPlanter(l.root,[l])
    planter.plant((_x,_y,z)=>z<-.16 ? .15 : 0,0,new Vector3(1,0,0),.2,1,speed)
    return at(l.foot).y
  }
  assert.ok(height(2)>height(0)+.06)
})
