import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, Vector3, AnimationMixer } from 'three'
import { rigAsset } from './fighter.ts'
import { blows, StoneDuel } from '../src/hollows/duel.ts'
import { Encounters, type Player } from '../src/hollows/encounters.ts'
import { trollPose } from '../src/hollows/troll-pose.ts'
import { coffers, progress, trials, trialAction } from '../src/hollows/trials.ts'
import { den, grove, below, type Point } from '../src/hollows/layout.ts'
import { mystery, remember, remembered, manifests, spirits, hollowNotes } from '../src/hollows/lore.ts'
import { newGame, snapshot, load, resetGame } from '../src/save/session.ts'

const at = { x: den.x, z: den.z - 1.7, y: 4 }
const player: Player = { armed: true, guard: 'none', guardYaw: Math.PI, evading: false, speed: 0 }
function encounter() {
  const g = newGame()
  g.clock.state.seconds = 19.5 * 3600
  const log: string[] = []
  let out: Point | undefined
  const c = new Encounters(
    g,
    { feedback: (r) => log.push(r), mighty: () => true, say: (s) => log.push(s) },
    (p) => {
      out = p
    },
  )
  c.ready = true
  c.update(at, 0.1, player, true)
  const tick = (count: number) => {
    for (let i = 0; i < count && !out; i++) c.update(at, 1 / 60, player, true)
  }
  return { c, g, log, tick, arrival: () => out }
}
test('the troll keeps the old peaceful exchange and still accepts a duel later', () => {
  const { c, g } = encounter()
  assert.equal(c.interact(at, true, false), undefined)
  assert.match(
    mystery(
      g,
      at,
      () => 0,
      () => {},
      true,
    )!,
    /iron/,
  )
  const saved = snapshot(g, undefined, 'manual-1', 'Peace')
  resetGame(g)
  load(g, saved)
  assert.ok(remembered(g, 'troll'))
  c.update(at, 0.01, player, true)
  assert.match(c.interact(at, false, true)!, /Challenge/)
  assert.ok(!c.target.active())
  c.interact(at, true, true)
  assert.ok(c.target.active())
  assert.equal(c.interact(at, true, false), '')
  c.update({ ...at, z: 41 }, 0.1, player, true)
  assert.ok(!c.target.active())
})
test('one impact each, then recovery by the eastern ladder without losing gear', () => {
  const { c, g, log, tick, arrival } = encounter()
  const time = g.clock.state.seconds
  c.interact(at, true, true)
  tick(500)
  assert.deepEqual(
    log.filter((m) => m === 'hurt' || m === 'swing'),
    ['swing', 'hurt', 'swing', 'hurt', 'swing', 'hurt'],
  )
  assert.equal(g.clock.state.seconds, time + 14400)
  assert.ok(below(arrival()!) && arrival()?.x === 111)
  assert.ok(!c.target.active())
})
test('the ledge holds the troll prize until collected, including across saves', () => {
  const { c, g } = encounter()
  const coin = 'northbound:silver-penny'
  c.interact(at, true, true)
  for (let i = 0; i < 5; i++) c.target.struck({ point: [99, 5, 51], at: 0, travel: 0.12 }, 0, 1)
  assert.equal(c.target.health!().hp, 0)
  assert.ok(!c.target.active())
  const before = g.bag.inventory.count(coin)
  load(g, snapshot(g, undefined, 'manual-1', 'Won'))
  assert.match(c.interact(at, true, true)!, /47/)
  load(g, snapshot(g, undefined, 'manual-1', 'Collected'))
  c.interact(at, true, true)
  assert.equal(g.bag.inventory.count(coin), before + 47)
  resetGame(g)
  assert.ok(!remembered(g, 'stone-oath'))
})
test('committed facing, rolls, guard direction and timed counters', () => {
  for (const [guard, yaw, evade, expected] of [
    ['up', 0, false, 'hurt'],
    ['none', Math.PI, true, 'miss'],
    ['parry', Math.PI, false, 'parry'],
    ['up', Math.PI, false, 'block'],
    ['none', undefined, false, 'block'],
  ] as const) {
    const f = new StoneDuel()
    f.start()
    assert.equal(f.step(at, 0.4, guard, yaw, evade), 'swing')
    assert.ok(f.warning)
    assert.equal(f.step(at, 0.87, guard, yaw, evade), expected)
    assert.ok(!f.warning)
    assert.equal(f.step(at, 0.1, guard, yaw, evade), undefined)
    if (expected === 'parry') {
      assert.ok(f.open)
      f.strike(true)
      assert.equal(f.hp, 6)
    }
  }
  const f = new StoneDuel()
  f.start()
  f.step(at, 0.4, 'none', 0, false)
  assert.equal(f.step({ ...at, z: den.z + 1.5 }, 0.9, 'none', 0, false), 'miss')
})
test('three different strokes use the actual rig, keep both feet planted and unwind cleanly', async () => {
  const { scene, animations } = await rigAsset('npc-raider-chief')
  const root = new Group()
  root.scale.setScalar(1.73)
  root.add(scene)
  const mixer = new AnimationMixer(scene)
  mixer.clipAction(animations.find((a) => a.name === 'Idle')!).play()
  const rig = trollPose(scene),
    fight = new StoneDuel()
  const pos = (id: string) => scene.getObjectByName('mixamorig' + id)!.getWorldPosition(new Vector3())
  fight.start()
  for (const move of blows) {
    fight.turn++
    fight.move = move
    for (let frame = 0; frame <= 42; frame++) {
      mixer.update(0.016)
      const left = pos('LeftFoot'),
        right = pos('RightFoot'),
        head = pos('Head')
      fight.elapsed = (move.wind * frame) / 30
      rig.pose(fight)
      assert.ok(pos('LeftFoot').distanceTo(left) < 0.04 && pos('RightFoot').distanceTo(right) < 0.04)
      const l = pos('LeftHand'),
        r = pos('RightHand')
      assert.ok(Number.isFinite(l.y + r.y))
      if (frame === 20) {
        if (move.name === 'hammer') assert.ok(l.y > head.y && r.y > head.y)
        else if (move.name === 'sweep') assert.ok(r.x < -0.85)
        else assert.ok(l.x > 0.9)
      }
      if (frame === 30) assert.ok(Math.max(l.z, r.z) > 1.15)
      rig.restore()
      assert.ok(pos('Head').distanceTo(head) < 0.0001)
    }
  }
})
test('Huldra slips away from steel and runners, waits while walking, and returns to stillness', () => {
  const { c, g } = encounter()
  const p = { ...grove, x: 91, y: 21 }
  g.clock.state.seconds = 6 * 3600
  c.update(p, 0.1, player, true)
  assert.match(c.interact(p, true, true)!, /weapon/)
  c.update(p, 4, { ...player, armed: false, speed: 1.55 }, true)
  assert.match(c.interact(p, true, false)!, /still/)
  c.update(p, 4, { ...player, armed: false }, true)
  assert.equal(c.interact(p, true, false), undefined)
  c.update(p, 0.1, { ...player, armed: false, speed: 4 }, true)
  assert.ok(c.hidden > 0)
  c.update(p, 0, { ...player, armed: false }, true)
  assert.equal(c.hidden, 3.2)
})
for (const [i, t] of trials.entries())
  test(t.name + ' remembers the sequence and awards one working ring', () => {
    const g = newGame()
    const press = (k: number) => trialAction(g, { x: t.x + 3 * k, z: t.z + t.side, y: 4 }, true)
    const box = { ...coffers[i]!, y: 4 }
    assert.equal(
      mystery(
        g,
        { ...box, y: 18 },
        () => 18,
        () => {},
        true,
      ),
      undefined,
    )
    assert.match(trialAction(g, box, false)!, /Read/)
    assert.equal(progress(g, t), 0)
    press(t.order[0])
    press(t.order[2])
    assert.equal(progress(g, t), 0)
    press(t.order[0])
    load(g, snapshot(g, undefined, 'manual-1', 'One'))
    assert.equal(progress(g, t), 1)
    press(t.order[1])
    press(t.order[2])
    assert.ok(hollowNotes(g).some((line) => line.includes('coffer')))
    const { inventory, equipment } = g.bag
    while (inventory.addAll({ item: 'northbound:seax', count: 1 })) {}
    assert.match(trialAction(g, box, true)!, /room/)
    assert.equal(progress(g, t), 3)
    inventory.take('northbound:seax', 1)
    assert.equal(trialAction(g, box, true), t.reward)
    assert.equal(trialAction(g, box, true), undefined)
    assert.equal(inventory.count(t.item), 1)
    const s = i === 0 ? spirits[0] : spirits[2]
    g.clock.state.seconds = (24 + s.hour + 0.5) * 3600
    assert.ok(!manifests(g, s))
    assert.ok(equipment.equip(inventory, inventory.entries().find((e) => e.stack.item === t.item)!.index).ok)
    assert.ok(manifests(g, s))
    remember(g, s.id)
    load(g, snapshot(g, undefined, 'manual-1', 'Ring'))
    assert.ok(manifests(g, s))
    assert.equal(progress(g, t), 4)
    g.clock.state.seconds += 7200
    assert.ok(!manifests(g, s))
  })
