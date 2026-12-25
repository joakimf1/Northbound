import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, type Vector3 } from 'three'
import type { Motor, Pose } from '../src/character/motor.ts'
import { arms, arrowItem, arrowsLeft, bowItem, hasBow, type ArmsFrame } from '../src/combat/arms.ts'
import { newGame } from '../src/save/session.ts'

/** The traveller's weapons with no rig (the #procedural fixture) and every call to the host logged. */
function armed(worn?: Parameters<typeof arms>[0]['worn']) {
  const game = newGame()
  const scene = new Scene()
  const log: string[] = []
  const view = { yaw: 0, get heading() { return this.yaw }, shook: 0, shake(n: number) { this.shook = n }, zoom() {} }
  const them = arms({
    game,
    scene,
    camera: new PerspectiveCamera(),
    view: view as never,
    meshy: undefined,
    worn,
    play: (kind) => log.push('play ' + kind),
    say: (text) => log.push('say ' + text),
    redrawBag: () => log.push('redraw'),
    motor: () => ({ castSegment: () => undefined }) as unknown as Motor,
    archery: () => undefined,
    contest: () => ({ loose() {}, shot() {}, update() {} }) as never,
    roadArrow: () => false,
  })
  const keys = { bow: false, attack: false, draw: false }
  const frame = (over: Partial<ArmsFrame> = {}) =>
    them.update({
      pose: { x: 0, y: 0, z: 0, yaw: 0 } as Pose,
      frame: 1 / 60,
      onBoat: false,
      busy: false,
      live: true,
      outside: true,
      input: {
        takeBow: () => [keys.bow, (keys.bow = false)][0],
        takeAttack: () => [keys.attack, (keys.attack = false)][0],
        takeDraw: () => [keys.draw, (keys.draw = false)][0],
        guarding: false,
      } as never,
      ...over,
    })
  return { game, scene, log, view, them, keys, frame }
}

test('the bow and arrows are counted worn or carried', () => {
  const { game } = armed()
  assert.ok(hasBow(game.bag))
  assert.equal(arrowsLeft(game.bag), 20)
  game.bag.inventory.take(bowItem, 1)
  game.bag.inventory.take(arrowItem, 5)
  assert.ok(!hasBow(game.bag))
  assert.equal(arrowsLeft(game.bag), 15)
})

test('2 puts a carried bow and its arrows on and raises it; not in a panel or aboard', () => {
  const { game, them, keys, frame, log } = armed()
  keys.bow = true
  frame({ busy: true })
  keys.bow = true
  frame({ onBoat: true })
  assert.equal(them.bow.state, 'away')
  assert.equal(game.bag.equipment.at('ranged/0'), undefined)
  keys.bow = true
  frame()
  assert.equal(game.bag.equipment.at('ranged/0')?.item, bowItem)
  assert.equal(game.bag.equipment.at('quiver/0')?.count, 20)
  assert.ok(log.includes('redraw'))
  assert.notEqual(them.bow.state, 'away')
  // Without a bow: said so.
  const bare = armed()
  bare.game.bag.inventory.take(bowItem, 1)
  bare.keys.bow = true
  bare.frame()
  assert.ok(bare.log.includes('say You carry no bow.'))
})

test('the straw dummy is a target on the course: struck, it sways, puffs and shakes the view', () => {
  const { them, log, frame, view } = armed()
  let course = false
  const pushes: number[][] = []
  them.addDummy({ sway: { push: (dx, dz, force) => pushes.push([dx, dz, force]) } }, () => course)
  const dummy = them.targets.find((t) => t.id === 'dummy')!
  assert.ok(!dummy.active())
  course = true
  assert.ok(dummy.active())
  dummy.struck({ point: [0, 1, -0.5], travel: 0.12 } as never, 0, -0.5)
  assert.deepEqual(pushes, [[0, -0.5, 1]])
  assert.ok(log.includes('play straw'))
  // Hit-stop: the fighters' step is slowed and the view shakes.
  assert.ok(frame() < 1 / 60)
  assert.ok(view.shook > 0)
})

test('a bag change keeps a worn bow raised; taking the bow off lowers it', () => {
  const { game, them, keys, frame } = armed()
  keys.bow = true
  frame()
  assert.notEqual(them.bow.state, 'away')
  them.bagChanged()
  assert.notEqual(them.bow.state, 'away')
  game.bag.equipment.unequip(game.bag.inventory, 'ranged/0')
  assert.equal(game.bag.equipment.at('ranged/0'), undefined)
  them.bagChanged()
  assert.equal(them.bow.state, 'away')
})

test('rearm and stow put everything away', () => {
  const { them, keys, frame } = armed()
  keys.bow = true
  frame()
  them.stow()
  assert.equal(them.bow.state, 'away')
  keys.bow = true
  frame()
  them.rearm()
  assert.equal(them.bow.state, 'away')
  assert.equal(them.blade.state, 'sheathed')
})

test('a guard catches the edge before it reaches a later target in the same sweep', () => {
  let x = -1
  const { them } = armed({
    bladeSegment(_slot: string, base: Vector3, tip: Vector3) {
      base.set(x, 1, -0.5)
      tip.set(x, 1, -1.5)
      return true
    },
  } as Parameters<typeof arms>[0]['worn'])
  const { blade, strike, targets } = them
  const contacts: string[] = []
  for (const [id, at] of [
    ['behind', 0.55],
    ['guard', -0.48],
  ] as const) {
    targets.push({
      id,
      active: () => true,
      capsule: { x: at, z: -1, y0: 0.5, y1: 1.7, radius: 0.19 },
      struck() {
        contacts.push(id)
        if (id === 'guard') strike.contact(true)
      },
    })
  }
  const pose = { x: 0, y: 0, z: 0, yaw: 0 } as Pose
  blade.setDrawn()
  strike.press(blade, 'light', 1, 'sword')
  strike.update(0, blade)
  them.sweep(pose)
  strike.update(0.3, blade)
  assert.ok(strike.cutting)
  x = 1
  them.sweep(pose)
  assert.ok(strike.caught && !strike.cutting)
  x = -1
  them.sweep(pose)
  assert.deepEqual(contacts, ['guard'])
})

test('a drawn weapon follows the nearby opponent and leaves room for lateral footwork', () => {
  const { them } = armed()
  const { blade, strike, targets } = them
  const at = { x: 0, z: 0 }
  const capsule = { x: 1, z: -1, y0: 0.5, y1: 1.7, radius: 0.3 }
  targets.push({
    id: 'fighter',
    capsule,
    active: () => true,
    health: () => ({ name: 'Fighter', hp: 3, max: 3, player: 3, warning: false, engaged: true }),
    struck() {},
  })
  assert.equal(them.follow(at), undefined)
  blade.setDrawn()
  assert.equal(them.follow(at), capsule)
  strike.press(blade, 'light', 1, 'sword')
  strike.update(0, blade)
  const step = { x: 1, z: 0, jump: true, pace: 'jog' as const }
  them.steer(step, at)
  assert.ok(step.x > 0 && step.x < 1)
  assert.equal(step.jump, false)
  // Held a little longer than it takes to catch the eye, so one who steps in
  // and out does not make the view waver.
  capsule.z = -4.7
  assert.equal(them.follow(at), capsule)
  capsule.z = -5.4
  assert.equal(them.follow(at), undefined)
  capsule.z = -4.7
  assert.equal(them.follow(at), undefined)
})

test('camera lift is reserved for an engaged low target and releases when it goes down', () => {
  const { them } = armed()
  let alive = true
  const at = { x: 0, z: 0 }
  them.targets.push({
    id: 'predator',
    capsule: { x: 0, z: -1.5, y0: 0.36, y1: 0.88, radius: 0.34 },
    head: { x: 0, z: -0.86, y0: 0.73, y1: 0.97, radius: 0.24 },
    active: () => alive,
    health: () => ({ name: 'Wolf', hp: 2, max: 2, player: 3, warning: false, engaged: true }),
    struck() {},
  })
  them.blade.setDrawn()
  them.follow(at)
  assert.ok(them.lowFocus)
  alive = false
  assert.equal(them.follow(at), undefined)
  assert.ok(!them.lowFocus)
})
