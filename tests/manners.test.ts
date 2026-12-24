// How the raiders on the roads fight (src/combat/manners.ts, ambush.ts,
// road-band.ts): the rules alone, on the fight's own clock.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Ambush, type Defence, type Exchange, type Quarry } from '../src/combat/ambush.ts'
import { foeAttacks } from '../src/combat/foe-attacks.ts'
import { commits, manners, type Manner, type Move } from '../src/combat/manners.ts'
import { RoadBand } from '../src/combat/road-band.ts'

const dt = 1 / 60
const all = Object.keys(manners) as Manner[]
const movesOf = (manner: Manner): Move[] => {
  const { moves, answer, crowded, opener } = manners[manner]
  return [...moves, answer, ...(crowded ? [crowded] : []), ...(opener ? [opener] : [])]
}
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
/** The yaw that looks from one to the other. */
const toward = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(a.x - b.x, a.z - b.z)

/** Lets a raider at a player who does as `player` says, and tells what happened each frame. */
function bout(manner: Manner, seconds: number, player: (q: Quarry, foe: Ambush, t: number) => Defence | void, seed = 7919) {
  const foe = new Ambush({ x: 0, z: -6 }, manner, { random: dice(seed) })
  const q: Quarry = { x: 0, z: 0, yaw: 0, swings: false, mighty: false }
  const seen: { t: number; event?: Exchange; range: number; facing: number; clip: string }[] = []
  for (let t = 0; t < seconds; t += dt) {
    const defence = player(q, foe, t) ?? 'none'
    const event = foe.step(q, undefined, defence, dt, q.yaw)
    foe.hits = 0
    seen.push({ t, event, range: far(foe.at, q), facing: foe.facing, clip: foe.clip })
  }
  return { foe, seen, events: seen.flatMap(({ event }) => event ?? []) }
}
const watches = (q: Quarry, foe: Ambush) => { q.yaw = toward(q, foe.at) }

test('what each raider does fits what his body is told to do', () => {
  for (const manner of all) {
    const { near, far: most } = manners[manner]
    assert.ok(near < most, manner)
    for (const move of movesOf(manner)) {
      const { hits, length } = foeAttacks[move.attack], what = `${manner} ${move.attack}`
      const tempo = hits[0]![0] / move.windup
      assert.ok(tempo > 0.55 && tempo < 1.35, `${what} is played at ${tempo.toFixed(2)}`)
      assert.equal(!!move.again, hits.length > 1, what + ': a second blow is told and shown')
      if (move.again) assert.ok(Math.abs(move.again - (hits[1]![0] - hits[0]![0]) / tempo) < 0.01, what + ': the second blow comes when it is seen')
      assert.ok(move.windup + move.rest > hits.at(-1)![1], what + ': strikes again before he is through')
      assert.ok(move.best < move.to && move.from < move.best && commits(move) >= move.best, what)
      assert.ok(length > hits.at(-1)![1])
    }
    // From where he likes to stand he can reach with something.
    assert.ok(manner === 'knife' || movesOf(manner).some((move) => commits(move) > near), manner)
  }
})

test('the spearman stays at the end of his spear', () => {
  const { seen, events } = bout('spear', 20, (q, foe) => {
    watches(q, foe)
    return 'up'
  })
  const settled = seen.filter(({ t }) => t > 4)
  const mean = settled.reduce((sum, { range }) => sum + range, 0) / settled.length
  assert.ok(mean > 1.8 && mean < 2.6, 'keeps ' + mean.toFixed(2) + ' m')
  assert.ok(events.includes('swing') && (events.includes('block') || events.includes('opened')))
  // He gives ground to someone who walks at him, slower than they walk.
  let gave = 0
  bout('spear', 6, (q, foe, t) => {
    watches(q, foe)
    if (t < 4 || far(q, foe.at) < 1.05) return
    const before = foe.at.z
    q.z -= 1.4 * dt
    gave = Math.max(gave, -before)
  })
  assert.ok(gave > 1.6, 'backs off')
})

test('inside the point of a spear he has only the shaft', () => {
  const { events, foe } = bout('spear', 12, (q, foe) => {
    watches(q, foe)
    const d = far(q, foe.at)
    if (d > 1.05) {
      q.x += ((foe.at.x - q.x) / d) * 3 * dt
      q.z += ((foe.at.z - q.z) / d) * 3 * dt
    }
  })
  assert.ok(events.includes('hit'), 'and he does use it')
  assert.equal(foe.move!.attack, 'staff')
  assert.ok(foe.inside)
})

test('a thrust passes whoever has stepped aside or come inside', () => {
  const struck = (step: (q: Quarry, foe: Ambush, since: number) => void) => {
    let since = -1
    const { events } = bout('spear', 20, (q, foe) => {
      if (since < 0) watches(q, foe)
      if (foe.attacking && foe.move!.attack !== 'staff') step(q, foe, (since = since < 0 ? 0 : since + dt))
      else since = -1
    })
    return { hit: events.filter((e) => e === 'hit').length, miss: events.filter((e) => e === 'miss').length }
  }
  const aside = struck((q, foe) => {
    const a = toward(foe.at, q)
    q.x += Math.cos(a) * 2.2 * dt
    q.z -= Math.sin(a) * 2.2 * dt
  })
  assert.ok(aside.miss > 3 && aside.hit <= 1, JSON.stringify(aside))
  assert.ok(struck(() => {}).hit > 3)
})

test('a shield stops plain blows from the front until it is opened', () => {
  const met = () => {
    const { foe } = bout('shield', 2.2, watches)
    // Whatever he had begun is over.
    for (let i = 0; i < 90 && !foe.covers; i++) foe.step({ x: 0, z: 0, yaw: 0 }, undefined, 'none', dt, 0)
    assert.ok(foe.covers)
    return { foe, front: { x: foe.at.x - Math.sin(foe.facing), z: foe.at.z - Math.cos(foe.facing) }, back: { x: foe.at.x + Math.sin(foe.facing), z: foe.at.z + Math.cos(foe.facing) } }
  }
  const one = met()
  assert.equal(one.foe.strike(1, 'body', 0.6, { from: one.front }), 'caught')
  assert.equal(one.foe.health, one.foe.max)
  assert.equal(one.foe.caught, 1)
  assert.equal(one.foe.strike(1, 'body', 0.6, { from: one.back }), 'hit', 'from behind')
  const two = met()
  assert.equal(two.foe.strike(1, 'body', 0.6, { from: two.front, opens: true }), 'opened', 'a kick or a shove')
  assert.equal(two.foe.health, two.foe.max, 'which is no wound')
  assert.ok(!two.foe.covers)
  assert.equal(two.foe.strike(1, 'body', 0.6, { from: two.front }), 'hit')
  const three = met()
  assert.equal(three.foe.strike(2, 'body', 1, { from: three.front }), 'hit', 'a mighty blow')
  assert.equal(three.foe.health, three.foe.max - 1, 'at half its weight')
})

test('he answers from behind the shield, and shoves whoever only guards', () => {
  let answered = 0, told = 0
  bout('shield', 14, (q, foe) => {
    watches(q, foe)
    if (foe.covers && far(q, foe.at) < 1.75 && foe.strike(1, 'body', 0.6, { from: q }) === 'caught' && !told) told = 1
    if (told && foe.attacking) [answered, told] = [answered + 1, 0]
  })
  assert.ok(answered >= 3)
  const { events, seen } = bout('shield', 14, (q, foe) => {
    watches(q, foe)
    return 'up'
  })
  assert.ok(seen.some(({ clip }) => clip === 'shove'))
  assert.ok(events.includes('opened') && !events.includes('hit'), 'a shove wounds nobody')
})

test('the knife man works his way round to the back of whoever does not turn', () => {
  let behind = 0
  const { events } = bout('knife', 12, (q, foe) => {
    q.yaw = 0
    if (foe.behind(q) && foe.attacking) behind++
  })
  assert.ok(behind > 30, 'and strikes from there')
  assert.ok(events.includes('hit'))
  // Whoever turns with him is not stabbed in the back.
  const seen = bout('knife', 12, (q, foe) => {
    const off = Math.atan2(Math.sin(toward(q, foe.at) - q.yaw!), Math.cos(toward(q, foe.at) - q.yaw!))
    q.yaw! += Math.max(-3.4 * dt, Math.min(3.4 * dt, off))
    assert.ok(!foe.behind(q))
  })
  assert.ok(seen.events.includes('swing'), 'he loses his patience')
})

test('wounds in a row make every raider cover himself and answer', () => {
  for (const manner of all) {
    const foe = new Ambush({ x: 0, z: -1.6 }, manner, { health: 9, random: dice(11) })
    const q = { x: 0, z: 0, yaw: 0 }
    for (let i = 0; i < 90; i++) foe.step(q, undefined, 'none', dt, 0)
    foe.hits = 0
    let wounds = 0
    while (wounds < manners[manner].breaks) {
      // From the back, where no shield is.
      const from = { x: foe.at.x + Math.sin(foe.facing), z: foe.at.z + Math.cos(foe.facing) }
      assert.equal(foe.strike(1, 'body', 0.6, { from }), 'hit', manner)
      wounds++
      for (let i = 0; i < 12; i++) foe.step(q, undefined, 'none', dt, 0)
    }
    for (let i = 0; i < 60 && !foe.covers; i++) foe.step(q, undefined, 'none', dt, 0)
    assert.ok(foe.covers, manner)
    assert.equal(foe.strike(1, 'body', 0.6, { from: q }), 'caught', manner)
    // Whoever stays on him has it back.
    let swung = false
    for (let i = 0; i < 150 && !swung; i++) {
      const d = far(q, foe.at)
      if (d > 1.3) {
        q.x += ((foe.at.x - q.x) / d) * 2.5 * dt
        q.z += ((foe.at.z - q.z) / d) * 2.5 * dt
      }
      swung = foe.step(q, undefined, 'none', dt, toward(q, foe.at)) === 'swing'
    }
    assert.ok(swung, manner + ' answers')
  }
})

test('nobody turns in an instant, not even into a second blow', () => {
  for (const manner of all) {
    let was: number | undefined, most = 0
    bout(manner, 14, (q, foe, t) => {
      if (was !== undefined && t > 0.1) most = Math.max(most, Math.abs(Math.atan2(Math.sin(foe.facing - was), Math.cos(foe.facing - was))))
      was = foe.facing
      const a = toward(foe.at, q)
      q.x += Math.cos(a) * 1.8 * dt
      q.z -= Math.sin(a) * 1.8 * dt
    })
    assert.ok(most <= manners[manner].turns * dt + 1e-6 && most > 0, `${manner} ${most}`)
  }
})

test('no raider goes where he cannot stand', () => {
  // A strip of dry land with water on both sides.
  const ground = (x: number) => Math.abs(x) < 1.8
  for (const manner of all) for (const seed of [3, 5]) {
    const foe = new Ambush({ x: 0, z: -5 }, manner, { ground, random: dice(seed) })
    const q = { x: 0, z: 0, yaw: 0 }
    for (let t = 0; t < 14; t += dt) {
      foe.step(q, undefined, 'none', dt, 0)
      foe.hits = 0
      assert.ok(Math.abs(foe.at.x) < 1.86, `${manner} is out in the water at ${foe.at.x.toFixed(2)}`)
    }
  }
})

test('in a mixed band one strikes at a time and the others wait where they are of use', () => {
  for (const pair of [['axe', 'knife'], ['shield', 'axe'], ['axe', 'spear'], ['shield', 'knife']] as const) {
    const band = new RoadBand({ x: 0, z: -6 }, pair, { random: dice(29) })
    const q = { x: 0, z: 0, yaw: 0 }
    const struck = new Set<number>()
    let ring = 0, frames = 0
    for (let t = 0; t < 30; t += dt) {
      const lead = band.leader
      q.yaw = toward(q, lead.at)
      const event = band.step(q, undefined, 'none', dt, q.yaw)
      band.hits = 0
      assert.ok(band.members.filter((m) => m.attacking).length <= 1, pair.join())
      if (event === 'swing') struck.add(band.members.findIndex((m) => m.attacking))
      if (t < 5) continue
      frames++
      const wing = band.members.find((m) => m !== band.leader)!
      if (far(wing.at, q) > 1.1 && far(wing.at, q) < 3.6) ring++
    }
    assert.equal(struck.size, 2, pair.join() + ': both have their turn')
    assert.ok(ring / frames > 0.9, `${pair}: ${(ring / frames).toFixed(2)}`)
  }
})
