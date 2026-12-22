import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Quaternion, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { choose, forms, stepped, weapons, type FormId, type Way } from '../src/character/forms.ts'
import { Sheath } from '../src/character/draw.ts'
import { Strike } from '../src/character/strike.ts'
import { fighter, melee, traveller } from './fighter.ts'

const ways: Way[] = ['left', 'right', 'rush', 'dodge']
const styles = Object.keys(weapons) as (keyof typeof weapons)[]
const used = (style: keyof typeof weapons) => {
  const { light, heavy, way, counter } = weapons[style]
  return [...new Set<FormId>([...light, ...heavy, ...Object.values(way), counter])]
}

test('every weapon has strokes of its own, and no string repeats itself', () => {
  for (const style of styles) {
    const { light, heavy } = weapons[style]
    assert.equal(new Set(light).size, light.length, style)
    assert.ok(light.length >= 3 && heavy.length >= 2 && used(style).length >= 5, style)
    const own = style === 'seax' ? undefined : style
    for (const way of [undefined, ...ways]) {
      let last: FormId | undefined
      for (let chain = 0; chain < 9; chain++) {
        const next = choose(own, 'light', chain, { way, last })
        assert.notEqual(next, last, `${style} ${way} ${chain}`)
        last = next
      }
    }
    for (const way of ways) assert.equal(choose(own, 'light', 0, { way }), weapons[style].way[way])
  }
  assert.equal(new Set(styles.map((s) => weapons[s].light.join())).size, styles.length)
})

test('the times of every stroke follow each other', () => {
  for (const [id, f] of Object.entries(forms)) {
    assert.ok(f.from < f.hit[0] && f.hit[0] < f.hit[1] && f.hit[1] < f.link && f.link <= f.commit && f.commit < f.buffer && f.buffer < f.to, id)
    assert.equal(stepped(f, f.from - 1), 0)
    assert.equal(stepped(f, f.to), f.step[2])
    // The feet have arrived before the edge has passed.
    assert.ok(f.step[1] <= f.hit[1], id)
  }
})

/** Runs `seconds`, pressing whenever a press is taken; returns the strokes played. */
function string(style: Strike['style'], kinds: ('light' | 'heavy')[], pause = 0) {
  const sheath = new Sheath(), strike = new Strike()
  sheath.ready(true)
  const played: FormId[] = []
  let wait = 0
  for (let i = 0; i < 900 && (played.length < kinds.length || strike.playing); i++) {
    const n = strike.count + Number(strike.queued)
    if (!strike.queued && n < kinds.length && (!strike.playing || (!pause && strike.time > strike.form.hit[0]))) {
      wait += 1 / 60
      if (!n || wait > pause) {
        assert.ok(strike.press(sheath, kinds[n], 1, style))
        wait = 0
      }
    }
    const before = strike.count
    strike.update(1 / 60, sheath)
    if (strike.count !== before) played.push(strike.id)
  }
  return played
}

test('presses in a row play the string, a heavy one ends it by its length', () => {
  const { light, heavy } = weapons.sword
  const whole = light.map(() => 'light' as const)
  assert.deepEqual(string('sword', whole), light)
  assert.deepEqual(string('sword', [...whole, 'light']), [...light, light[0]])
  assert.deepEqual(string('sword', ['heavy']), [heavy[0]])
  assert.deepEqual(string('sword', ['light', 'heavy']), [light[0], heavy[1]])
  assert.deepEqual(string('sword', ['light', 'light', 'heavy', 'light']), [light[0], light[1], heavy[2], light[0]])
  assert.deepEqual(string('sword', ['light', 'light', 'light'], 0.3), light.slice(0, 3), 'slow clicks carry it on')
  assert.deepEqual(string('sword', ['light', 'light'], 0.8), [light[0], light[0]], 'a real pause begins again')
})

test('a stroke steps in to an opponent and stops at the right distance', () => {
  const sheath = new Sheath()
  sheath.ready(true)
  const travel = (distance: number, id?: FormId) => {
    const strike = new Strike()
    strike.press(sheath, 'light', 1, 'sword')
    strike.update(0, sheath)
    if (id) assert.equal(strike.id, id)
    let walked = 0
    while (strike.playing) {
      strike.targetDistance = distance - walked
      walked += strike.lunge / 120
      strike.update(1 / 120, sheath)
    }
    return walked
  }
  assert.ok(Math.abs(travel(Infinity, 'hew') - forms.hew.step[2]) < 0.04)
  assert.ok(travel(1.1) < 0.02, 'no step into someone already there')
  assert.ok(Math.abs(travel(2) - (2 - forms.hew.gap)) < 0.03)
  assert.ok(travel(9) < 1.3, 'and never a run')
})

test('mighty blows are the finishers and the heavy ones', () => {
  const sheath = new Sheath()
  sheath.ready(true)
  const blow = (kind: 'light' | 'heavy', id: FormId) => {
    const strike = new Strike()
    strike.press(sheath, kind, 1, 'sword')
    strike.update(0, sheath)
    strike.id = id
    strike.form = forms[id]
    return strike.blow
  }
  assert.ok(!blow('light', 'hew').mighty)
  assert.ok(blow('light', 'smash').mighty)
  assert.ok(blow('heavy', 'riser').mighty)
  assert.ok(blow('heavy', 'riser').force > blow('light', 'riser').force)
})

test('every stroke of every weapon lands on people and beasts at fighting distance', async (t) => {
  t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
  const missed: string[] = []
  // A knife and the shortest cuts need another step at the far end.
  const far = (name: string, id: FormId) => (name === 'seax' || id === 'sweep' ? 1.6 : 1.9)
  for (const name of melee) {
    const f = await fighter(name)
    for (const id of used(f.style ?? 'seax')) for (const low of [false, true]) {
      // Nobody goes for a wolf in a leap, from beside the ear or with a level
      // sweep (Strike.focus).
      if (low && (id === 'leap' || id === 'sweep' || id === 'highThrust')) continue
      for (const distance of low ? [1.2, 1.5] : [1, 1.4, far(name, id)]) {
        f.reset()
        for (let i = 0; i < 8; i++) f.step()
        assert.ok(f.strike.press(f.blade, 'light', 1, f.style))
        const body = low
          ? { x: 0, z: -distance, y0: 0.36, y1: 0.88, radius: 0.34 }
          : { x: 0, z: -distance, y0: 0.55, y1: 1.55, radius: 0.32 }
        let hit = false, room = Infinity
        f.strike.update(0, f.blade)
        f.strike.id = id
        f.strike.form = forms[id]
        f.strike.time = forms[id].from
        f.strike.low = low
        while (f.strike.playing) {
          hit = f.step(1 / 60, distance, [body]) || hit
          room = Math.min(room, f.headRoom())
          if (f.twoHanded) assert.ok(f.palmGap() < 0.006, `${name} ${id}: hand off the haft`)
          assert.ok(f.tip.y > -0.45, `${name} ${id}: deep in the ground (${f.tip.y.toFixed(2)})`)
        }
        assert.ok(room > 0.11, `${name} ${id}: ${room.toFixed(2)} m from the face`)
        if (!hit) missed.push(`${name} ${id} ${distance}${low ? ' wolf' : ''}`)
      }
    }
  }
  assert.deepEqual(missed, [])
})

test('a fighter looks at the opponent, stands on the feet and never breaks a wrist', async (t) => {
  t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
  const spot = () => new Vector3(), turn = new Quaternion(), degrees = 180 / Math.PI
  for (const name of ['seax', 'sword', 'bearded-axe', 'spear', 'dane-axe', 'hunting-spear']) {
    const f = await fighter(name)
    const at = (bone: string, prefix = 'mixamorig') => f.actor.model.getObjectByName(prefix + bone)!.getWorldPosition(spot())
    const wrist = (side: string) => {
      const fingers = spot().set(0, 1, 0).applyQuaternion(f.actor.model.getObjectByName(`mixamorig${side}Hand`)!.getWorldQuaternion(turn))
      return fingers.angleTo(at(side + 'Hand').sub(at(side + 'ForeArm'))) * degrees
    }
    for (const id of used(f.style ?? 'seax')) {
      f.reset()
      for (let i = 0; i < 40; i++) f.step()
      f.strike.press(f.blade, 'light', 1, f.style)
      f.strike.update(0, f.blade)
      f.strike.id = id
      f.strike.form = forms[id]
      f.strike.time = 0
      const feet = () => [at('LeftToeBase'), at('RightToeBase')]
      let before = feet(), slid = 0
      while (f.strike.playing) {
        f.step(1 / 60, 1.5)
        const what = `${name} ${id} at ${f.strike.time.toFixed(2)}`
        const gaze = at('headfront', '').sub(at('Head')).setY(0)
        assert.ok(gaze.angleTo(spot().set(0, 0, -1)) * degrees < 8, what + ': looks away')
        assert.ok(wrist('Right') < 62, `${what}: right wrist ${wrist('Right').toFixed(0)} degrees`)
        assert.ok(wrist('Left') < 62, `${what}: left wrist ${wrist('Left').toFixed(0)} degrees`)
        const now = feet()
        if (id !== 'leap') assert.ok(Math.min(now[0]!.y, now[1]!.y) < 0.12, what + ': off the ground')
        // The foot that slides least is the one stood on.
        slid += Math.min(...now.map((p, i) => Math.hypot(p.x - before[i]!.x, p.z - before[i]!.z)))
        before = now
      }
      assert.ok(slid < 0.45, `${name} ${id}: skates ${slid.toFixed(2)} m`)
    }
  }
})

test('one stroke runs into the next without whipping round, and back to rest', async (t) => {
  t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
  const last = new Vector3()
  for (const name of ['seax', 'sword', 'bearded-axe', 'dane-axe', 'spear', 'hunting-spear']) {
    const f = await fighter(name)
    const weapon = weapons[f.style ?? 'seax']
    /** The furthest the point moves in a frame while the strokes change. */
    const change = (kinds: ('light' | 'heavy')[], way?: Way) => {
      f.reset()
      for (let i = 0; i < 12; i++) f.step()
      f.strike.count = 0
      f.strike.press(f.blade, kinds[0], 1, f.style, way)
      const played: FormId[] = []
      let most = 0, since = Infinity, seen = 0
      for (let i = 0; i < 600 && (f.strike.playing || i < 2); i++) {
        if (f.strike.cutting && !f.strike.queued && f.strike.count < kinds.length)
          f.strike.press(f.blade, kinds[f.strike.count], 1, f.style)
        last.copy(f.tip)
        f.step(1 / 60, 1.4)
        since++
        if (f.strike.count !== seen) {
          played.push(f.strike.id)
          since = seen ? 0 : Infinity
          seen = f.strike.count
        }
        if (since < 14 && !f.strike.cutting) most = Math.max(most, f.tip.distanceTo(last))
      }
      assert.equal(played.length, kinds.length)
      assert.ok(most < 1.2, `${name} ${played.join(' > ')}: ${most.toFixed(2)} m in a frame`)
      return played
    }
    const whole = weapon.light.map(() => 'light' as const)
    assert.deepEqual(change([...whole, 'light']), [...weapon.light, weapon.light[0]])
    for (let n = 1; n < whole.length; n++) change([...whole.slice(0, n), 'heavy', 'light'])
    change(['heavy', 'light'])
    for (const way of ways) change(['light', 'light', 'light'], way)
    for (let i = 0; i < 60; i++) {
      last.copy(f.tip)
      f.step()
    }
    assert.ok(f.tip.distanceTo(last) < 0.02, name + ' comes to rest')
  }
})
