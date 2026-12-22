// Fishing through the winter ice (ice.ts): cut a hole with Ottar's chisel (N),
// kneel by it and lower the line (F), strike when it jerks (F). It works in a
// gale, when the skiff stays tied up; a hole gives only so many cod a day, and
// a night's frost closes it, so it asks for more walking than rowing does.
// State: the delta 'ravnhavn:ice/holes' = [x, z, cut at (world seconds), cod
// taken] for each open hole. All numbers are PROPOSED balance.
import type { FieldActions } from '../character/field-actions.ts'
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { biteWindow, castRest, practice } from '../simulation/skills.ts'
import { biteFactor, weatherAt } from '../simulation/weather.ts'
import { hookBonus } from '../economy/improvements.ts'
import { freshCod } from './fishing.ts'
import { bears, iceInside, iceOn, iceTop, thinRim } from './ice.ts'

const line = 'northbound:fishing-line'
export const holesId = 'ravnhavn:ice/holes'
export const hole = {
  /** Half the width of the hole. */
  radius: 0.2,
  /** How far in front of the feet it is cut. */
  reach: 0.62,
  /** Metres between holes, and how many can be open at once. */
  apart: 1.6,
  most: 4,
  /** Metres of water needed under the ice. */
  depth: 1,
  /** Cod in one hole before they have moved on. */
  cod: 6,
  /** World seconds until the frost has closed it. */
  open: 0.75 * SECONDS_PER_DAY,
} as const

export interface Hole {
  x: number
  z: number
  cut: number
  taken: number
}

interface Walker {
  x: number
  y: number
  z: number
  yaw: number
  grounded: boolean
}

/** The holes that are open now; none once the ice has gone. */
export function holesIn(game: GameState): Hole[] {
  const now = game.clock.state.seconds
  if (iceOn(now) !== 'firm') return []
  const saved = game.deltas.get(holesId)
  if (!Array.isArray(saved)) return []
  const out: Hole[] = []
  for (const entry of saved) {
    if (!Array.isArray(entry) || entry.length !== 4 || !entry.every((n) => typeof n === 'number' && Number.isFinite(n))) continue
    const [x, z, cut, taken] = entry as number[]
    if (now >= cut! && now - cut! < hole.open && bears(x!, z!)) out.push({ x: x!, z: z!, cut: cut!, taken: Math.max(0, taken!) })
  }
  return out.slice(0, hole.most)
}
function store(game: GameState, holes: readonly Hole[]) {
  if (holes.length) game.deltas.set(holesId, holes.map((h) => [h.x, h.z, h.cut, h.taken]))
  else game.deltas.revert(holesId)
}

/** True for someone standing on the ice itself, not on the beach beside it. */
export const onIce = (seconds: number, at: Walker) =>
  iceOn(seconds) === 'firm' && at.grounded && Math.abs(at.y - iceTop) < 0.09 && iceInside(at.x, at.z) > 0

export type IceStage = 'idle' | 'waiting' | 'bite'

export function iceFishing(
  game: GameState,
  field: FieldActions,
  hooks: {
    /** Height of the sea bed. */
    bed(x: number, z: number): number
    walker(): Walker
    /** Puts weapons away and clears held keys before a gesture. */
    ready(): void
    say(text: string): void
    /** The bag changed. */
    refresh(): void
  },
) {
  let stage: IceStage = 'idle'
  let remaining = 0
  let casts = 0
  let at: Hole | undefined
  let rested = -Infinity
  const now = () => game.clock.state.seconds
  const near = (w: Walker) => {
    let best: Hole | undefined
    let distance = 1.25
    for (const h of holesIn(game)) {
      const d = Math.hypot(h.x - w.x, h.z - w.z)
      if (d < distance) {
        distance = d
        best = h
      }
    }
    return best
  }
  /** The hole is left alone a little after a catch (a new game starts the count again). */
  const settling = () => {
    const left = rested - game.playSeconds
    return left > 0 && left <= castRest(game) + 1
  }
  const target = (h: { x: number; z: number }) => ({ x: h.x, y: iceTop, z: h.z })
  const stop = () => {
    stage = 'idle'
    remaining = 0
    at = undefined
  }

  /** Why no hole can be cut here, or undefined where one can. */
  function refusal(w: Walker, x: number, z: number) {
    if (iceInside(x, z) < thinRim + 0.35) return 'Too near the edge. The ice is thin beyond the spruce twigs.'
    if (hooks.bed(x, z) > -hole.depth) return 'Too shallow here. Go further out for cod.'
    const holes = holesIn(game)
    if (holes.some((h) => Math.hypot(h.x - x, h.z - z) < hole.apart)) return 'Too close to the other hole. It would crack across.'
    if (holes.length >= hole.most) return 'Enough holes for one day. The ice has to carry you home.'
  }

  /** The rod dips and jerks while a cod is on (field-pose.ts). */
  const tug = () => {
    if (field.active?.kind === 'angle') field.active.pull = Number(stage === 'bite')
  }

  return {
    get stage() {
      return stage
    },
    get at() {
      return at
    },
    /** N: cuts a hole in front of the traveller. */
    cut(w: Walker) {
      if (field.busy || !onIce(now(), w) || near(w)) return
      const x = w.x - Math.sin(w.yaw) * hole.reach, z = w.z - Math.cos(w.yaw) * hole.reach
      const no = refusal(w, x, z)
      if (no) return no
      hooks.ready()
      const spot = { x, z }
      field.start('chisel', {
        target: target(spot),
        finish() {
          if (iceOn(now()) !== 'firm') return
          store(game, [...holesIn(game), { x, z, cut: now(), taken: 0 }])
          hooks.say('The chisel goes through, and dark water wells up.')
        },
      })
      return 'Cutting a hole · Move to stop'
    },
    /** F by an open hole: lowers the line, or strikes. */
    use(w: Walker) {
      if (stage === 'bite' && at) {
        const caught = at
        if (!game.bag.inventory.addAll({ item: freshCod, count: 1 })) {
          remaining = Math.max(remaining, 2)
          return 'Your bag is full. Make room to land the cod.'
        }
        store(game, holesIn(game).map((h) => (h.x === caught.x && h.z === caught.z ? { ...h, taken: h.taken + 1 } : h)))
        rested = game.playSeconds + castRest(game)
        practice(game, 'fishing', 1)
        stop()
        tug()
        field.rise()
        hooks.refresh()
        return 'You pull a cod up through the ice.'
      }
      if (stage === 'waiting') {
        stop()
        field.rise()
        return 'Line drawn up.'
      }
      if (field.busy || !onIce(now(), w)) return
      const h = near(w)
      if (!h) return
      if (!game.bag.inventory.count(line)) return 'You need a fishing line. Ask Ottar on the pier.'
      if (h.taken >= hole.cod) return 'The cod have moved on from this hole. Cut another.'
      if (settling()) return
      hooks.ready()
      if (!field.start('angle', { target: target(h) })) return
      at = h
      stage = 'waiting'
      remaining = (4.6 + (casts++ % 3) * 1.3) * biteFactor(weatherAt(now()))
      return 'Line lowered.'
    },
    step(dt: number) {
      if (stage === 'idle') return
      // Moving, a menu or a blow ends the gesture, and the fishing with it.
      if (field.active?.kind !== 'angle') return stop()
      remaining -= dt
      if (remaining > 0) return
      if (stage === 'waiting') {
        stage = 'bite'
        remaining = biteWindow(game) + hookBonus(game)
        tug()
      } else {
        stop()
        tug()
        field.rise()
        hooks.say('It let go.')
      }
    },
    /** What the keys do here, if anything. */
    prompt(w: Walker) {
      if (stage === 'bite') return 'F · Pull up the cod'
      if (stage === 'waiting') return 'Watch the line · F to draw it up'
      if (!onIce(now(), w)) return
      if (field.active?.kind === 'chisel') return 'Cutting a hole · Move to stop'
      if (field.busy) return
      const h = near(w)
      if (h) {
        if (!game.bag.inventory.count(line)) return 'Fishing line required'
        if (h.taken >= hole.cod) return 'The cod have moved on · Cut another hole'
        return settling() ? 'Let the hole settle' : 'F · Lower the line'
      }
      const inside = iceInside(w.x, w.z)
      if (inside < thinRim + 0.9) return 'The ice creaks · Turn back'
      const x = w.x - Math.sin(w.yaw) * hole.reach, z = w.z - Math.cos(w.yaw) * hole.reach
      return refusal(w, x, z) ? undefined : 'N · Cut a hole with Ottar’s chisel'
    },
    stop,
  }
}

/** Ottar on whether the ice will bear, for his dialogue. */
export function ottarOnIce(seconds: number) {
  const ice = iceOn(seconds)
  if (ice === 'firm')
    return 'It bears. The bight past the creek freezes first. Keep inside the spruce twigs, take my chisel to it with N, and lower your line with F. A hole gives a few cod, then they move on.'
  if (ice === 'skim') return 'Not yet. It would take a gull and no more. Give it two cold nights.'
  if (ice === 'breaking') return 'Stay off it now. It is breaking up, and I have pulled enough fools out of the fjord.'
  return 'There is no ice this time of year. The skiff will have to do.'
}
