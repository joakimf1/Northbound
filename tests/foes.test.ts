import test from 'node:test'
import assert from 'node:assert/strict'
import { Guard } from '../src/character/guard.ts'
import type { Pose } from '../src/character/motor.ts'
import { Strike } from '../src/character/strike.ts'
import type { Target } from '../src/combat/arms.ts'
import { foes, type Foe, type FoesHost } from '../src/combat/foes.ts'
import { Impact } from '../src/combat/impact.ts'
import { ambush, lurks, nextNightOut } from '../src/combat/outlaw.ts'
import { Sparring } from '../src/combat/sparring.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { newGame } from '../src/save/session.ts'

const silver = 'northbound:silver-penny'
const yard = { x: -10.5, z: 26.5, yaw: -Math.PI / 2 }

/** Brand's model stood in for by its bout alone: no mesh, no axe to sweep. */
function standIn(home = yard, name = 'sparring-partner') {
  const bout = new Sparring(home, undefined, () => 0.5)
  const target = { x: home.x, z: home.z, y0: 0.55, y1: 1.55, radius: 0.32 }
  return {
    root: { visible: true },
    bout,
    target,
    update() {
      target.x = bout.x
      target.z = bout.z
    },
    axe: () => false,
    body: () => ({ id: name, x: bout.x, y: 0, z: bout.z, stature: 1.9 }),
  } as unknown as Foe
}

const at = (x: number, z: number, yaw = 0) => ({ x, y: 0, z, yaw }) as Pose
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

/** Foes on a night the outlaw is out, with every call to the host logged. */
async function night(options: { outside?: boolean; blocked?: boolean; edge?: FoesHost['edge'] } = {}) {
  const game = newGame()
  game.clock.state.seconds = nextNightOut(1) * SECONDS_PER_DAY + 21 * 3600
  game.bag.inventory.add({ item: silver, count: 50 })
  const log: string[] = []
  const said: string[] = []
  const shown: (string | undefined)[] = []
  const targets: Target[] = []
  const keys: ((event: KeyboardEvent) => void)[] = []
  const state = { outside: options.outside ?? true, blocked: options.blocked ?? false }
  Object.assign(globalThis, {
    addEventListener(type: string, listener: (event: KeyboardEvent) => void) {
      if (type === 'keydown') keys.push(listener)
    },
  })
  const strike = new Strike()
  const them = foes({
    edge: options.edge,
    load: async (home, name) => standIn(home, name),
    game,
    strike,
    guard: new Guard(),
    impact: new Impact(),
    targets,
    play: (kind) => log.push('play ' + kind),
    score: { show: (score, name) => log.push(`score ${name} ${score ? score.player + '-' + score.partner : '-'}`) },
    terms: { show: (text) => shown.push(text) },
    flinch: () => log.push('flinch'),
    say: (text) => {
      said.push(text)
      log.push('say')
    },
    refreshBelongings: () => log.push('refresh'),
    outside: () => state.outside,
    blocked: () => state.blocked,
    wake: () => log.push('wake'),
  })
  await settle()
  const press = (code: string) => {
    let taken = false
    const event = {
      code,
      repeat: false,
      preventDefault: () => (taken = true),
      stopImmediatePropagation() {},
    } as unknown as KeyboardEvent
    for (const key of keys) key(event)
    return taken
  }
  return { game, them, log, said, shown, targets, state, press, strike }
}

test('both load as blade targets, Brand shown on the trail and the outlaw hidden', async () => {
  const { them, targets } = await night()
  assert.deepEqual(targets.map((t) => t.id).sort(), ['outlaw', 'partner'])
  assert.equal(them.root('sparring-partner')?.visible, true)
  assert.equal(them.root('outlaw')?.visible, false)
  assert.equal(them.root('someone'), undefined)
  // Neither is a target until a bout is on.
  assert.ok(targets.every((t) => !t.active()))
  const { brand, outlaw } = them.bodies()
  assert.equal(brand.length, 1)
  assert.equal(outlaw.length, 0)
  them.show(false)
  assert.equal(them.root('sparring-partner')?.visible, false)
  them.show(true)
  assert.equal(them.root('sparring-partner')?.visible, true)
  assert.equal(them.root('outlaw')?.visible, false)
})

test('#procedural loads neither', async () => {
  const game = newGame()
  const targets: Target[] = []
  const them = foes({
    load: undefined,
    game,
    strike: new Strike(),
    guard: new Guard(),
    impact: new Impact(),
    targets,
    play() {},
    score: { show() {} },
    terms: { show() {} },
    flinch() {},
    say() {},
    refreshBelongings() {},
    outside: () => true,
    blocked: () => false,
    wake() {},
  })
  await settle()
  assert.equal(targets.length, 0)
  assert.deepEqual(them.bodies(), { brand: [], outlaw: [] })
  assert.equal(them.update(at(ambush.x, ambush.z + 5), 1 / 60, true, false, true), undefined)
})

test('the outlaw steps out within hail, names his toll, and F pays it unless a panel is open', async () => {
  const { game, them, said, shown, press, state, log } = await night()
  // Far off: nothing.
  them.update(at(ambush.x, ambush.z + 30), 1 / 60, false, false, true)
  assert.equal(said.length, 0)
  them.update(at(ambush.x, ambush.z + 5), 1 / 60, false, false, true)
  assert.match(said.at(-1)!, /“10 silver, or we dance\.”/)
  assert.equal(shown.at(-1), '[F] Pay 10 silver  [X] Fight')
  assert.equal(them.root('outlaw')?.visible, true)
  assert.equal(them.bodies().outlaw.length, 1)
  // A panel is open: F is left for it.
  state.blocked = true
  assert.equal(press('KeyF'), false)
  state.blocked = false
  // Off the trail: the same.
  state.outside = false
  assert.equal(press('KeyF'), false)
  state.outside = true
  assert.equal(press('KeyF'), true)
  assert.match(said.at(-1)!, /He takes 10 silver/)
  assert.ok(log.includes('refresh'))
  assert.equal(game.bag.inventory.count(silver), 40)
  assert.equal(lurks(game), false)
  them.update(at(ambush.x, ambush.z + 5), 1 / 60, false, false, true)
  assert.equal(shown.at(-1), undefined)
  assert.equal(them.root('outlaw')?.visible, false)
  // Paid: a second F does nothing.
  assert.equal(press('KeyF'), false)
})

test('he does not step out to someone aboard a boat, and outrunning him settles the night', async () => {
  const { game, them, said } = await night()
  them.update(at(ambush.x, ambush.z + 5), 1 / 60, false, true, true)
  assert.equal(said.length, 0)
  them.update(at(ambush.x, ambush.z + 5), 1 / 60, false, false, true)
  assert.equal(said.length, 1)
  them.update(at(ambush.x, ambush.z + 19), 1 / 60, false, false, true)
  assert.match(said.at(-1)!, /outrun him/)
  assert.equal(lurks(game), false)
})

test('a drawn blade answers him: he fights, holds the view, and robs a loser after the frame', async () => {
  const { them, said, log, targets } = await night()
  const where = at(ambush.x, ambush.z + 3, 0)
  them.update(where, 1 / 60, false, false, true)
  let seen: { x: number; z: number } | undefined
  let won = -1
  for (let i = 0; i < 30 * 60 && won < 0; i++) {
    seen = them.update(where, 1 / 30, true, false, true) ?? seen
    if (log.includes('refresh')) won = i
  }
  assert.ok(said.includes('"Have it your way!"'))
  assert.ok(seen && Math.hypot(seen.x - where.x, seen.z - where.z) < 5, 'the view keeps him in sight')
  assert.ok(log.includes('score Outlaw 0-0'))
  assert.ok(log.includes('flinch'))
  assert.ok(won >= 0, 'the outlaw wins a bout against a traveller who never moves')
  // Robbed now; woken at the trail foot only once the frame is over.
  assert.equal(log.at(-1), 'score Outlaw 0-3')
  assert.ok(!log.includes('wake'))
  await settle()
  assert.deepEqual(log.slice(-2), ['wake', 'say'])
  assert.ok(log.indexOf('refresh') < log.indexOf('wake'))
  assert.ok(!targets.find((t) => t.id === 'outlaw')!.active())
})

test("Brand's bout: a drawn blade near him starts it, and a struck blow counts", async () => {
  const { them, said, log, targets } = await night()
  const near = at(yard.x - 3, yard.z, -Math.PI / 2)
  them.update(near, 1 / 60, true, false, true)
  assert.equal(said.at(-1), 'Brand: "First to three!"')
  const partner = targets.find((t) => t.id === 'partner')!
  assert.ok(partner.active())
  partner.struck({ point: [0, 0, 0], travel: 0.1 } as never, 0, 0)
  assert.match(said.at(-1)!, /^"/, 'he says something of it')
  assert.ok(log.includes('play hit'))
  const seen = them.update(near, 1 / 60, true, false, true)
  assert.ok(seen && Math.hypot(seen.x - yard.x, seen.z - yard.z) < 3, 'the view keeps him in sight')
  assert.equal(log.filter((l) => l.startsWith('score Brand')).at(-1), 'score Brand 1-0')
  // Off the trail nothing fights and the score is hidden.
  assert.equal(them.update(near, 1 / 60, true, false, false), undefined)
  assert.equal(log.at(-1), 'score Brand -')
})

test('a crossing before axe contact closes both damage windows without scoring', async () => {
  const { them, log, strike } = await night({
    edge(base, tip) {
      base.set(yard.x - .85, 1, yard.z - .4)
      tip.set(yard.x - .85, 1, yard.z + .4)
      return true
    },
  })
  const player = at(yard.x - 1.5, yard.z, -Math.PI / 2)
  const tick = () => them.update(player, 1 / 60, true, false, true)
  tick()
  const foe = them.nearest(player)!
  let x = yard.x - .5
  foe.axe = (base, tip) => {
    base.set(x, .75, yard.z)
    tip.set(x, 1.25, yard.z)
    return true
  }
  foe.bout.swept = true
  tick()
  foe.bout.state = 'attack'
  foe.bout.time = foe.bout.timing.attack.hit[0]
  strike.playing = true
  strike.time = strike.stroke.hit[0]
  x = player.x
  tick()
  assert.ok(strike.caught && !strike.cutting)
  assert.ok(foe.bout.opening && !foe.bout.cutting)
  assert.deepEqual(foe.bout.score, { player: 0, partner: 0 })
  assert.ok(log.includes('play block') && !log.includes('flinch'))
})
