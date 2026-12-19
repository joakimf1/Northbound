// The first hostile encounter (PROPOSED design and numbers). On some nights
// an outlaw waits on the lane up to the smallholding, where it climbs from
// the fork. He steps out and demands silver. Pay his toll, draw and fight
// him (a bout to three touches, src/combat/sparring.ts), or run: he will not
// follow far. Beat him and he flees for some days, dropping his purse and
// anything he took from you; Ulf pays a bounty and the village hears of it.
// Lose and he robs you: a share of your silver (by economy preset) and, on
// normal and hard, your most valuable trade goods. You come to at the foot
// of the village trail. With too little on you to be worth robbing, he holds
// you for ransom overnight instead (src/combat/ransom.ts). Defeat is never
// death (docs/GAME_DESIGN.md).
// Pure: main.ts shows him with the sparring partner's model and fight.
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { economyLevel, type EconomyLevel } from '../economy/difficulty.ts'
import { goods, traders } from '../economy/traders.ts'
import { tell } from '../npc/rumours.ts'
import { heldForRansom, hostageBelow, ransoms, releasedLine } from './ransom.ts'

export const outlawId = 'ravnhavn:wilds/outlaw'
export const guard = 'ravnhavn:npc/guard'
const silver = 'northbound:silver-penny'
/** On the holding lane above the fork, facing down toward the village. */
export const ambush = { x: -3.4, z: 60.2, yaw: -0.53 }
/** He comes out after dark and is gone by first light. */
export const night = { from: 20, to: 5 } as const
/** How close the player must come before he steps out and speaks. */
export const hail = 8
/** Beyond this, a player who ran has got away. */
export const escape = 18
/** Days he keeps away after a beating. */
export const lieLow = 5
export const purse = 6
export const bounty = 10
/** Share of carried silver he takes from a beaten player. */
export const robbery: Record<EconomyLevel, number> = { easy: 0.25, normal: 0.5, hard: 0.75 }

interface Saved {
  /** The last night settled: paid, fought or escaped. */
  settled: number
  /** First night he can be out again after a beating. */
  back: number
  /** What he took from the player and still has. */
  stash: [string, number][]
  /** 1 while Ulf owes the bounty. */
  owed: 0 | 1
}

const HOUR = 3600
/** The night an hour belongs to, named by the evening's day. */
export const nightOf = (seconds: number) => Math.floor((seconds - night.to * HOUR) / SECONDS_PER_DAY)

function read(game: GameState): Saved {
  const v = game.deltas.get(outlawId) as Partial<Saved> | null | undefined
  const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d)
  const stash = Array.isArray(v?.stash)
    ? v.stash.filter(
        (e): e is [string, number] =>
          Array.isArray(e) && typeof e[0] === 'string' && Number.isInteger(e[1]) && (e[1] as number) > 0,
      )
    : []
  return { settled: num(v?.settled, -1), back: num(v?.back, 0), stash, owed: v?.owed === 1 ? 1 : 0 }
}

function write(game: GameState, s: Saved) {
  game.deltas.set(outlawId, { settled: s.settled, back: s.back, stash: s.stash, owed: s.owed })
}

/** About one night in two, never the first, and a stable answer per night. */
export function outOn(n: number) {
  if (n < 1) return false
  let h = Math.imul(n ^ 0x5bd1e995, 0x27d4eb2d)
  h ^= h >>> 15
  return (h >>> 0) % 2 === 0
}

/** The first night from `from` (at least the second) on which he is out. */
export function nextNightOut(from: number) {
  let n = Math.max(1, from)
  while (!outOn(n)) n++
  return n
}

/** True while he is out on the lane tonight and the night is not settled. */
export function lurks(game: GameState) {
  const t = game.clock.state.seconds
  const hour = (t % SECONDS_PER_DAY) / HOUR
  if (hour >= night.to && hour < night.from) return false
  const n = nightOf(t)
  const s = read(game)
  return outOn(n) && n >= s.back && s.settled !== n
}

const count = (game: GameState, item: string) => game.bag.inventory.count(item)

/** What he asks: a fifth of the purse, at least 5 (or all of it), at most 30. */
export function toll(game: GameState) {
  const have = count(game, silver)
  return Math.min(have, Math.max(5, Math.min(30, Math.round(have / 5))))
}

export function demand(game: GameState) {
  const t = toll(game)
  return t
    ? `A man with an axe steps out of the trees: “${t} silver, and you walk on. Or we dance.”`
    : 'A man with an axe steps out of the trees, looks you over and spits. “Empty purse? Then run along.”'
}

function settle(game: GameState, change: (s: Saved) => void) {
  const s = read(game)
  s.settled = nightOf(game.clock.state.seconds)
  change(s)
  write(game, s)
}

/** F: hand over the toll. */
export function pay(game: GameState) {
  const t = toll(game)
  if (t) game.bag.inventory.take(silver, t)
  settle(game, () => {})
  return t
    ? `You hand over ${t} silver. He weighs it, grins and steps back among the trees.`
    : 'He waves you on.'
}

/** The player got far enough away. */
export function escaped(game: GameState) {
  settle(game, () => {})
  return 'You have outrun him. He does not follow past the fork.'
}

/** An item's worth to a robber: the best reference value any trader lists. */
const worth = (item: string) =>
  Math.max(1, ...traders.flatMap((t) => t.listings.filter((l) => l.item === item).map((l) => l.value)))

/** The most valuable stack of trade goods carried. */
function richest(game: GameState) {
  let best: [string, number] | undefined
  let most = 0
  for (const item of Object.values(goods)) {
    const n = count(game, item)
    const w = n * worth(item)
    if (n && w > most) {
      best = [item, n]
      most = w
    }
  }
  return best
}

/**
 * He won the bout. Takes his share and, except on easy, the richest goods.
 * Returns what to say once the player has come to at the trailhead.
 */
export function robbed(game: GameState) {
  const level = economyLevel(game)
  const taken = Math.floor(count(game, silver) * robbery[level])
  const goodsTaken = level === 'easy' ? undefined : richest(game)
  if (taken) game.bag.inventory.take(silver, taken)
  if (goodsTaken) game.bag.inventory.take(goodsTaken[0], goodsTaken[1])
  // Too little to be worth robbing: he takes the player instead, and the hall
  // pays (src/combat/ransom.ts). The night is settled before the clock moves on.
  const value = taken + (goodsTaken ? goodsTaken[1] * worth(goodsTaken[0]) : 0)
  const hostage = value < hostageBelow
  settle(game, (s) => {
    if (goodsTaken) s.stash.push(goodsTaken)
    if (taken) s.stash.push([silver, taken])
    if (hostage) s.stash.push([silver, ransoms[level]])
  })
  if (hostage) return releasedLine(heldForRansom(game))
  const name = goodsTaken ? game.bag.inventory.registry.get(goodsTaken[0]).name.toLowerCase() : ''
  const what = [taken ? `${taken} silver` : '', goodsTaken ? `${name} ×${goodsTaken[1]}` : ''].filter(Boolean).join(' and ')
  return `You come to at the foot of the village trail, aching all over. ${what ? `The outlaw took ${what}.` : 'He found nothing worth taking.'} Ulf will want to hear of it.`
}

/** The player won the bout: he runs, dropping his purse and his loot. */
export function beaten(game: GameState) {
  const s = read(game)
  const loot: [string, number][] = [[silver, purse], ...s.stash]
  const dropped: string[] = []
  for (const [item, n] of loot) {
    const fits = Math.min(n, game.bag.inventory.room({ item, count: n }))
    if (!fits) continue
    game.bag.inventory.addAll({ item, count: fits })
    dropped.push(item === silver ? `${fits} silver` : `${game.bag.inventory.registry.get(item).name.toLowerCase()} ×${fits}`)
  }
  settle(game, (after) => {
    after.back = after.settled + 1 + lieLow
    after.stash = []
    after.owed = 1
  })
  tell(game, 'outlaw', guard)
  return `The outlaw throws down his axe and runs for the trees. He leaves ${dropped.length ? dropped.join(', ') : 'nothing you can carry'}. Tell Ulf.`
}

/** Ulf's topic, offered while there is something to say about the outlaw. */
export function offersOutlaw(game: GameState, speaker: string, topic: string) {
  if (topic !== 'outlaw') return true
  const s = read(game)
  return speaker === guard && (s.owed === 1 || s.stash.length > 0)
}

export function outlawReply(game: GameState, speaker: string, topic: string) {
  if (speaker !== guard || topic !== 'outlaw') return undefined
  const s = read(game)
  if (s.owed) {
    s.owed = 0
    write(game, s)
    game.bag.inventory.addAll({ item: silver, count: bounty })
    game.standing.apply(guard, { kind: 'friendship', delta: 4 })
    return `You ran him off? Good. Hallvard set a price on that one. Here: ${bounty} silver, and my thanks.`
  }
  if (s.stash.length)
    return 'He waits on the lane to your holding after dark, some nights. Beat him and what he took is yours again. Go armed, and guard yourself.'
  return undefined
}

/** Journal lines. */
export function outlawNotes(game: GameState) {
  const s = read(game)
  const notes: string[] = []
  if (s.stash.length) notes.push('The outlaw on the holding lane robbed you. Beat him to get it back.')
  if (s.owed) notes.push('Ulf owes you a bounty for the outlaw.')
  return notes
}
