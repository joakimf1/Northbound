// Brand in the yard and, some nights, the outlaw on the holding lane
// (src/combat/outlaw.ts): their bouts against the traveller's blade and
// guard, the outlaw's demand, toll and robbery, and the score and view lock
// that follow whichever bout is on. Both use Brand's model and bout.

import { hitZone, type HitZone } from './contact.ts'
import { Vector3, type Object3D } from 'three'
import type { Guard } from '../character/guard.ts'
import type { Pose } from '../character/motor.ts'
import type { loadSparringPartner } from '../character/sparring-partner.ts'
import type { Strike } from '../character/strike.ts'
import type { GameState } from '../save/session.ts'
import type { boutScore } from '../ui/bout-score.ts'
import type { Play, Target } from './arms.ts'
import type { Impact } from './impact.ts'
import { ambush, beaten, demand, escape, escaped, hail, lurks, pay, robbed, toll } from './outlaw.ts'
import { remark } from './remarks.ts'
import type { Opponent, SparEvent } from './sparring.ts'
import { sweepHit, type Capsule } from './sweep.ts'

export type Foe = Awaited<ReturnType<typeof loadSparringPartner>>
/** A foe's axe, swept against the traveller like the traveller's blade. */
type Swing = { base: Vector3; tip: Vector3; last: readonly [Vector3, Vector3]; valid: boolean }
const swing = (): Swing => ({
  base: new Vector3(),
  tip: new Vector3(),
  last: [new Vector3(), new Vector3()] as const,
  valid: false,
})

export interface FoesHost {
  /**
   * Loads a foe on Brand's model, at `home` (Brand's yard by default) under
   * `name`; undefined (#procedural) loads neither.
   */
  load: ((home?: { x: number; z: number; yaw: number }, name?: string) => Promise<Foe>) | undefined
  game: GameState
  strike: Strike
  guard: Guard
  impact: Impact
  /** The blade's targets; each foe adds his own. */
  targets: Target[]
  play: Play
  score: Pick<ReturnType<typeof boutScore>, 'show'>
  /** The line under the view with the outlaw's terms (src/ui/encounter-hint.ts). */
  terms: { show(text: string | undefined): void }
  flinch(zone?:HitZone): void
  say(text: string): void
  /** The bag changed: weapons lowered, gear and panel redrawn. */
  refreshBelongings(): void
  /** On the trail, not the course. */
  outside(): boolean
  /** A panel is open. */
  blocked(): boolean
  /** After a robbery: the traveller comes to at the foot of the trail. */
  wake(): void
  /** Developer immortality (src/dev/tools.ts): the outlaw's blows never land. Brand's bouts stay fair. */
  spared?(): boolean
}

export function foes(host: FoesHost) {
  const { game, strike, guard, impact, play, score, terms, say } = host
  const axe = swing(),
    outlawAxe = swing()
  const playerCapsule: Capsule = { x: 0, z: 0, y0: 0, y1: 0, radius: 0.32 }
  // Brand spars in the yard: draw a blade near him to start a bout.
  let partner: Foe | undefined
  let partnerSaw = 0
  /** His swings the player has guarded in a row, for a remark. */
  let guardedRun = 0
  if (host.load)
    host
      .load()
      .then((loaded) => {
        partner = loaded
        loaded.root.visible = host.outside()
        host.targets.push({
          id: 'partner',
          capsule: loaded.target,
          active: () => host.outside() && loaded.bout.fighting,
          struck(contact) {
            const zone=hitZone(contact.point[1]-loaded.target.y0+.55)
            const result = loaded.bout.struck(zone,strike.kind==='kick' || strike.kind==='bash')
            const { player, partner: his } = loaded.bout.score
            if (result === 'blocked') {
              strike.contact(true)
              play('block')
            }
            else if (result) play('hit')
            if (result) impact.hit(result === 'blocked' ? 0.3 : result === 'yielded' ? 1 : 0.75)
            if (result === 'touched')
              say(`Touch! ${player}–${his}. ${remark('touched')}`)
            if (result === 'yielded')
              say(`Brand yields, ${player}–${his}. "Well struck. Again?"`)
          },
        })
      })
      .catch((error) => console.warn('Sparring partner unavailable', error))
  // Some nights an outlaw blocks the lane to the smallholding.
  let outlaw: Foe | undefined
  let outlawSaw = 0
  /** Hidden; stepped out with his demand; or fighting. */
  let encounter: 'hidden' | 'demand' | 'fight' = 'hidden'
  if (host.load)
    host
      .load(ambush, 'outlaw')
      .then((loaded) => {
        outlaw = loaded
        loaded.root.visible = false
        host.targets.push({
          id: 'outlaw',
          capsule: loaded.target,
          active: () => host.outside() && loaded.bout.fighting,
          struck(contact) {
            const zone=hitZone(contact.point[1]-loaded.target.y0+.55)
            const result = loaded.bout.struck(zone,strike.kind==='kick' || strike.kind==='bash')
            const { player, partner: his } = loaded.bout.score
            if (result === 'blocked') {
              strike.contact(true)
              play('block')
            }
            else if (result) play('hit')
            if (result) impact.hit(result === 'blocked' ? 0.3 : result === 'yielded' ? 1 : 0.75)
            if (result === 'touched') say(`Touch! ${player}–${his}.`)
            if (result === 'yielded') {
              encounter = 'hidden'
              say(beaten(game))
              host.refreshBelongings()
            }
          },
        })
      })
      .catch((error) => console.warn('Outlaw unavailable', error))
  // F while he waits for an answer: pay his toll.
  addEventListener(
    'keydown',
    (event) => {
      if (event.code !== 'KeyF' || event.repeat || encounter !== 'demand' || host.blocked()) return
      if (!host.outside()) return
      event.preventDefault()
      event.stopImmediatePropagation()
      encounter = 'hidden'
      say(pay(game))
      host.refreshBelongings()
    },
    { capture: true },
  )
  /**
   * A foe's turn this frame: his bout against the player's strokes and guard,
   * and his axe swept from last frame's place to this one's.
   */
  function duel(
    foe: Foe,
    swing: Swing,
    saw: number,
    armed: boolean,
    at: Pose,
    fight: number,
  ): SparEvent[] {
    const opponent: Opponent = {
      x: at.x,
      z: at.z,
      armed,
      strikes: strike.count !== saw && strike.playing,
      striking: strike.playing && strike.time <= strike.stroke.hit[1],
      yaw: at.yaw + guard.angle,
      guard: guard.parrying ? 'parry' : guard.up ? 'up' : 'none',
      untouchable: foe === outlaw && !!host.spared?.(),
    }
    const events = foe.bout.update(fight, opponent)
    foe.update(fight)
    const axeHeld = foe.axe(swing.base, swing.tip)
    if (axeHeld && swing.valid && foe.bout.cutting) {
      playerCapsule.x = at.x
      playerCapsule.z = at.z
      playerCapsule.y0 = at.y + 0.3
      const lowering=.38*(at.travel?.sneak ?? 0)+.58*(at.travel?.crawl ?? 0)
      playerCapsule.y1 = at.y + 1.5-lowering
      const contact = sweepHit(
          swing.last[0].toArray(),
          swing.last[1].toArray(),
          swing.base.toArray(),
          swing.tip.toArray(),
          playerCapsule,
        )
      if (contact) {
        for (const event of foe.bout.axeLanded(opponent)) {
          if (event.kind==='touch-player') event.zone=hitZone((contact.point[1]-at.y)*1.8/(1.8-lowering))
          events.push(event)
        }
      }
    }
    swing.valid = axeHeld
    swing.last[0].copy(swing.base)
    swing.last[1].copy(swing.tip)
    return events
  }
  /** Sounds, flinches and remarks every foe's bout shares. */
  function aftermath(events: SparEvent[], foe: Foe, name: string, teaches = true) {
    // Brand teaches as he fights; the outlaw only fights.
    const said = (kind: Parameters<typeof remark>[0]) => (teaches ? ' ' + remark(kind) : '')
    for (const event of events) {
      const { player, partner: his } = foe.bout.score
      if (event.kind === 'swing') play('swing', 0.8)
      if (event.kind === 'touch-player') {
        host.flinch(event.zone)
        play('hit')
        impact.hit(0.9)
        say(`${name} touches you, ${player}–${his}.${said('touch-player')}`)
        guardedRun = 0
      }
      if (event.kind === 'guarded') {
        play('block')
        impact.hit(0.35)
        if (teaches && ++guardedRun % 3 === 0) say(`${name}: ${remark('guarded-often')}`)
      }
      if (event.kind === 'parried') {
        guard.parried()
        play('block', 1.25)
        impact.hit(0.6)
        say(`Parried! ${name} is off balance.${said('parried')}`)
        guardedRun = 0
      }
    }
  }

  return {
    /** Brand, and the outlaw once he has stepped out, are solid. */
    bodies() {
      return {
        brand: partner ? [partner.body()] : [],
        outlaw: outlaw && encounter !== 'hidden' ? [outlaw.body()] : [],
      }
    },
    /** The model for a solid body's id, for the camera's clearance. */
    root(id: string): Object3D | undefined {
      return id === 'sparring-partner' ? partner?.root : id === 'outlaw' ? outlaw?.root : undefined
    },
    /** Off the trail (the course) neither shows; back on it, Brand does. */
    show(outside: boolean) {
      if (partner) partner.root.visible = outside
      if (outlaw && !outside) outlaw.root.visible = false
    },
    /**
     * The frame's bouts: Brand's, and the outlaw's demand and fight. Shows
     * the score and the outlaw's terms; returns the yaw to lock the view to
     * while a bout is fought.
     */
    update(pose: Pose, fight: number, bladeOut: boolean, onBoat: boolean, outside: boolean) {
      // Brand watches the player's blade and fights back.
      if (partner && outside) {
        const events = duel(partner, axe, partnerSaw, bladeOut, pose, fight)
        partnerSaw = strike.count
        for (const event of events) {
          const { player, partner: his } = partner.bout.score
          if (event.kind === 'challenge')
            say('Brand: "Three touches wins. Guard yourself!"')
          if (event.kind === 'won')
            say(`Brand wins the bout, ${his}–${player}. "Again?"`)
        }
        aftermath(events, partner, 'Brand')
      }
      // The outlaw steps out, waits for an answer and fights a refusal.
      if (outlaw && outside) {
        const away = Math.hypot(pose.x - ambush.x, pose.z - ambush.z)
        if (encounter === 'hidden' && !onBoat && away < hail && lurks(game)) {
          encounter = 'demand'
          say(demand(game))
        } else if (encounter === 'demand') {
          // Paid, or first light: the night is over for him.
          if (!lurks(game)) encounter = 'hidden'
          // Drawing a blade, or pushing past him, is an answer too.
          else if (bladeOut || away < 2.2) encounter = 'fight'
          else if (away > escape) {
            encounter = 'hidden'
            say(escaped(game))
          }
        } else if (encounter === 'fight' && outlaw.bout.state === 'waiting' && away > escape) {
          encounter = 'hidden'
          say(escaped(game))
        }
        if (encounter !== 'hidden' || outlaw.bout.state !== 'waiting') {
          const events = duel(outlaw, outlawAxe, outlawSaw, encounter === 'fight', pose, fight)
          for (const event of events) {
            if (event.kind === 'challenge') say('The outlaw: "Have it your way!"')
            // Ran more than 12 m from the fight.
            if (event.kind === 'reset' && encounter === 'fight') {
              encounter = 'hidden'
              say(escaped(game))
            }
          }
          aftermath(events, outlaw, 'The outlaw', false)
          if (events.some((e) => e.kind === 'won')) {
            encounter = 'hidden'
            const said = robbed(game)
            host.refreshBelongings()
            // After this frame: he leaves the player at the foot of the trail.
            queueMicrotask(() => {
              host.wake()
              say(said)
            })
          }
        }
        outlawSaw = strike.count
        // He shows while he speaks or fights, and runs for the trees after yielding.
        const bout = outlaw.bout
        outlaw.root.visible =
          encounter !== 'hidden' || (bout.state === 'yielded' && bout.time < 2.4)
        terms.show(
          encounter === 'demand'
            ? toll(game)
              ? `F Pay ${toll(game)} silver · X Draw and fight · Run`
              : 'Walk on'
            : undefined,
        )
      } else terms.show(undefined)
      // The score and the view follow whichever bout is on.
      const foe = !outside ? undefined : [outlaw, partner].find((f) => f && f.bout.state !== 'waiting')
      score.show(foe?.bout.score, foe === outlaw ? 'Outlaw' : 'Brand')
      return foe?.bout.fighting ? Math.atan2(pose.x - foe.bout.x, pose.z - foe.bout.z) : undefined
    },
  }
}
