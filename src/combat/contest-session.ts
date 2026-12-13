// The archery contest as the game plays it: Ketil's challenge in
// conversation, his walk to the range, the round at the shooting mark, his
// answers arrow by arrow, and the prize. The rules are in contest.ts; this
// file holds the state that lives across frames and talks to the game.
import type { GameState } from '../save/session.ts'
import type { Village } from '../npc/village.ts'
import { silver } from '../npc/market-job.ts'
import { archeryRange } from '../world/routes.ts'
import { residents } from '../world/roster.ts'
import type { Shot } from './archery-view.ts'
import {
  Contest,
  arrowsEach,
  bestId,
  contestQuest,
  hunter,
  prizeFor,
  ringShare,
  roundsId,
  total,
} from './contest.ts'

/** Set the first time Ketil is beaten; later rounds pay less. */
const beatenFlag = 'ravnhavn:flag/ketil-beaten'
/** How far from the mark a shot still counts as shot from it. */
const atMark = 5
/** How long Ketil waits for the player to come to the mark, in seconds. */
const patience = 180
/** Hours between which there is light to shoot by. */
const light = { from: 7, to: 19.5 }
/** Pause before Ketil's arrow, and before the result, in seconds. */
const beat = 1.3

export interface Deps {
  game: GameState
  village: () => Village | undefined
  /** Puts an arrow of Ketil's in the target (share of the radius, angle). */
  stick: (share: number, angle: number) => void
  say: (text: string) => void
  hasBow: () => boolean
  arrows: () => number
  hour: () => number
  /** The sound of Ketil's bow. */
  twang: () => void
  /** Shows the score line, or hides it with undefined. */
  display: (text: string | undefined) => void
}

export function archeryContest(deps: Deps) {
  const { game } = deps
  const round = new Contest()
  const stand = residents.find((r) => r.id === hunter)!
  const place = stand.stops[stand.range!]!
  const queue: { at: number; run: () => void }[] = []
  let clock = 0
  let waited = 0
  let away = 0
  /** The score as the player has seen it: Ketil's arrow lands a beat later. */
  const shown = { n: 0, mine: 0, his: 0 }

  const number = (id: string) => {
    const value = game.deltas.get(id)
    return typeof value === 'number' ? value : 0
  }
  const beaten = () => game.standing.has(beatenFlag)
  const later = (seconds: number, run: () => void) =>
    queue.push({ at: clock + seconds, run })

  function show() {
    if (round.phase === 'off') return deps.display(undefined)
    if (round.phase === 'waiting')
      return deps.display('Archery · Go to the shooting mark')
    deps.display(
      `Archery · You ${shown.mine} · Ketil ${shown.his} · ` +
        `${Math.min(arrowsEach, shown.n + 1)} of ${arrowsEach}`,
    )
  }

  function end(why?: string) {
    queue.length = 0
    round.cancel()
    deps.village()?.callToRange(hunter, false)
    waited = away = 0
    show()
    if (why) deps.say(why)
  }

  function finish() {
    const result = round.result
    const mine = total(round.mine),
      his = total(round.his)
    const prize = prizeFor(result, beaten())
    game.deltas.set(roundsId, number(roundsId) + 1)
    if (mine > number(bestId)) game.deltas.set(bestId, mine)
    let line =
      result === 'win'
        ? `You win, ${mine} to ${his}.`
        : result === 'lose'
          ? `Ketil wins, ${his} to ${mine}. "Again, if you like."`
          : `A draw at ${mine}. "Once more, then."`
    if (prize.silver > 0) {
      game.bag.inventory.add({ item: silver, count: prize.silver })
      line += ` ${prize.silver} silver pennies from the pot.`
    }
    if (prize.friendship)
      game.standing.apply(hunter, { kind: 'friendship', delta: prize.friendship })
    if (prize.done) {
      game.standing.apply(hunter, { kind: 'flag', id: beatenFlag })
      game.standing.apply(hunter, { kind: 'quest', id: contestQuest, state: 'done' })
      line += ' Ketil nods. "You can shoot. Take what you have won."'
    } else if (result !== 'win' && !beaten()) {
      game.standing.apply(hunter, { kind: 'quest', id: contestQuest, state: 'offered' })
    }
    deps.say(line)
    round.phase = 'done'
    deps.village()?.callToRange(hunter, false)
    waited = away = 0
    // The score stays up a moment so the result can be read.
    later(6, () => {
      if (round.phase === 'done') {
        round.phase = 'off'
        show()
      }
    })
  }

  return {
    get active() {
      return round.phase === 'waiting' || round.phase === 'shooting'
    },

    /** Ketil's reply when the player takes up the challenge. */
    reply(speaker: string, topic: string) {
      if (speaker !== hunter || topic !== 'contest') return undefined
      if (this.active) return 'We have a round going. To the mark with you.'
      if (round.phase === 'done') return 'Give me a moment to settle the pot.'
      const hour = deps.hour()
      if (hour < light.from || hour >= light.to)
        return 'Not in this light. Come back by day, when we can see the straw.'
      if (!deps.hasBow()) return 'You will want a bow first. Come back when you have one.'
      if (deps.arrows() < arrowsEach)
        return `Six arrows each. Come back with ${arrowsEach} of your own.`
      if (!game.bag.inventory.clone().addAll({ item: silver, count: 6 }))
        return 'Make room in your bag for the pot first; I would hate to see it spilled.'
      round.begin(number(roundsId))
      shown.n = shown.mine = shown.his = 0
      if (!beaten())
        game.standing.apply(hunter, { kind: 'quest', id: contestQuest, state: 'active' })
      deps.village()?.callToRange(hunter, true)
      waited = away = 0
      show()
      return 'Six arrows each at the straw on the meadow beyond the hall. Highest total takes the pot. I will meet you at the shooting mark; stand on it, take your bow out, and loose when I have said "go".'
    },

    /** What the player says to start it, with their best so far. */
    prompt(speaker: string, topic: string) {
      if (speaker !== hunter || topic !== 'contest') return undefined
      const best = number(bestId)
      if (best > 0) return `Another round at the range? (Your best is ${best}.)`
      return undefined
    },

    /** Every frame while outside. */
    update(dt: number, pose: { x: number; z: number }) {
      clock += dt
      for (let i = queue.length - 1; i >= 0; i--)
        if (queue[i]!.at <= clock) queue.splice(i, 1)[0]!.run()
      if (!this.active) return
      const mark = archeryRange.mark
      const distance = Math.hypot(pose.x - mark.x, pose.z - mark.z)
      if (deps.hour() >= light.to) return end('The light is going. Ketil shrugs, and heads home.')
      if (round.phase === 'waiting') {
        const agent = deps.village()?.get(hunter)
        const there =
          agent !== undefined &&
          Math.hypot(agent.current.x - place.x, agent.current.z - place.z) < 1.5
        waited += dt
        if (waited > patience)
          return end('Ketil gets tired of waiting and goes back to his tracking.')
        if (there && distance < atMark) {
          round.ready()
          show()
          deps.say('Ketil: "Six arrows each. You first. Go."')
        }
        return
      }
      // Under way: walking off is giving up.
      away = distance > 40 ? away + dt : 0
      if (away > 20) end('You walked away from the contest. Ketil takes his arrows and goes.')
    },

    /**
     * An arrow was loosed. True if it is one of the six: shot from the mark
     * while the round is on.
     */
    loose(arrow: number, pose: { x: number; z: number }) {
      if (round.phase !== 'shooting') return false
      const mark = archeryRange.mark
      if (Math.hypot(pose.x - mark.x, pose.z - mark.z) > atMark) {
        deps.say('That one does not count. Shoot from the mark.')
        return false
      }
      return round.loose(arrow)
    },

    /** An arrow came to rest. */
    shot(shot: Shot) {
      const points = shot.kind === 'target' ? shot.score : 0
      const reply = round.land(shot.arrow, points)
      if (reply === undefined) return
      const n = round.mine.length
      later(beat, () => {
        deps.twang()
        deps.stick(ringShare(reply), Math.random() * Math.PI * 2)
        shown.n = n
        shown.mine = total(round.mine.slice(0, n))
        shown.his = total(round.his.slice(0, n))
        deps.say(
          `Arrow ${n}: you ${points}, Ketil ${reply}. ` +
            `Total ${shown.mine} to ${shown.his}.`,
        )
        show()
        if (n >= arrowsEach) later(beat * 1.5, finish)
      })
    },

    /** The state to show or save has changed (a load, a new game). */
    reset() {
      end()
    },
  }
}
