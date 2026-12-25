import { throwingSpear } from './throw.ts'
import { javelin, ravenbite } from '../items/armoury.ts'
// The traveller's weapons: the seax (draw, stroke, guard), the bow and its
// arrows, hit-stop, and what the blade sweeps through. main.ts makes it once
// and calls it from the fixed tick (steer) and the frame (update; then, after
// the rig has moved, poseBow, closeGrip and sweep).

import { Quaternion, Vector3 as V3, type PerspectiveCamera, type Scene } from 'three'
import { styleFor } from '../character/weapon-motion.ts'
import { Sheath } from '../character/draw.ts'
import type { gear } from '../character/gear.ts'
import { Guard } from '../character/guard.ts'
import type { keyboard } from '../character/input.ts'
import type { loadMeshyTraveller } from '../character/meshy.ts'
import type { Command, Motor, Pose } from '../character/motor.ts'
import { speeds } from '../character/motor.ts'
import { reachOf } from '../character/prop-pose.ts'
import { Strike } from '../character/strike.ts'
import { forms, type Way } from '../character/forms.ts'
import type { createView } from '../core/view.ts'
import { heldProps } from '../items/ravnhavn-set.ts'
import type { GameState } from '../save/session.ts'
import { drawTime, practice } from '../simulation/skills.ts'
import { dummyTarget } from '../world/dummy.ts'
import { strawPuff } from '../world/straw-puff.ts'
import { fillQuiver, retrieve, taken } from '../character/quiver.ts'
import { arrowRest, bowRadius, bowTurn } from './bow-flex.ts'
import { grasp, handleOf } from '../character/grasp.ts'
import { Bow, type Vec } from './archery.ts'
import type { loadArchery } from './archery-view.ts'
import type { archeryContest } from './contest-session.ts'
import { Impact } from './impact.ts'
import type { combatSounds } from './sounds.ts'
import { HitLog, sweepHit, type Capsule, type Contact } from './sweep.ts'
import { bladeTrail } from './trail.ts'

export const bowItem = 'northbound:hunting-bow'
export const arrowItem = 'northbound:arrow'

type Bag = GameState['bag']
/** Arrows in the quiver and the bag. */
export const arrowsLeft = (bag: Bag) =>
  (bag.equipment.at('quiver/0')?.count ?? 0) + bag.inventory.count(arrowItem)
/** Whether the traveller has a bow, worn or carried. */
export const hasBow = (bag: Bag) =>
  bag.equipment.at('ranged/0')?.item === bowItem || bag.inventory.count(bowItem) > 0

/** Something the blade can hit where the traveller is now. */
export interface Target {
  id: string
  capsule: Capsule
  bleeds?: boolean
  // A low quadruped's head extends in front of the chest.
  head?: Capsule
  health?: () => {name:string;hp:number;max:number;player:number;warning:boolean;engaged:boolean}
  active: () => boolean
  struck: (contact: Contact, dx: number, dz: number) => void
}

/** A combat sound, with its caption. */
export type Play = ReturnType<typeof combatSounds>
type Meshy = NonNullable<Awaited<ReturnType<typeof loadMeshyTraveller>>>
type Archery = Awaited<ReturnType<typeof loadArchery>>

export interface ArmsHost {
  game: GameState
  scene: Scene
  camera: PerspectiveCamera
  view: ReturnType<typeof createView>
  meshy: Meshy | undefined
  worn: ReturnType<typeof gear> | undefined
  wound?(force: number): void
  play: Play
  say(text: string): void
  /** Redraws the bag panel (arrows spent, the bow put on). */
  redrawBag(): void
  /** The motor the traveller walks with now: the trail's or the course's. */
  motor(): Motor
  archery(): Archery | undefined
  contest(): ReturnType<typeof archeryContest>
  /** An arrow struck a resident or road traveller: true if the road took it. */
  roadArrow(id: string): boolean
  hunting?: Pick<ReturnType<typeof import('../world/hunt.ts').hunt>, 'cast' | 'hit'>
}

export interface ArmsFrame {
  pose: Pose
  frame: number
  onBoat: boolean
  /** A panel is open. */
  busy: boolean
  /** In the middle of a sidestep or a roll. */
  evading?: boolean
  /** The view is live, not the lab's inspect poses. */
  live: boolean
  /** On the trail, not the course. */
  outside: boolean
  /** In another land than Hrafnfjord (src/westreach/). */
  abroad?: boolean
  input: ReturnType<typeof keyboard>
}

export function arms(host: ArmsHost) {
  const { game, camera, view } = host
  const bag = game.bag
  // The seax is drawn and sheathed with X; it starts in its sheath.
  const blade = new Sheath()
  const grip = { position: new V3(), rotation: new Quaternion() }
  // Left click stabs with the drawn seax (drawing it first if sheathed).
  const strike = new Strike()
  const guard = new Guard()
  // Press 2 for the bow: hold the right button to draw, click to loose.
  const bow = new Bow()
  const thrown = throwingSpear(host)
  let released = -1
  /** Puts the bow (and arrows) on if they are only carried. */
  function readyBow() {
    if (bag.equipment.at('ranged/0')?.item !== bowItem) {
      const at = bag.inventory.entries().find((e) => e.stack.item === bowItem)
      if (!at) return false
      bag.equipment.equip(bag.inventory, at.index)
    }
    if (!bag.equipment.at('quiver/0')) {
      const at = bag.inventory.entries().find((e) => e.stack.item === arrowItem)
      if (at) bag.equipment.equip(bag.inventory, at.index)
    }
    host.worn?.sync(bag.equipment)
    host.redrawBag()
    return bag.equipment.at('ranged/0')?.item === bowItem
  }
  function spendArrow() {
    if (!bag.equipment.spend('quiver/0', 1)) bag.inventory.take(arrowItem, 1)
    if (!bag.equipment.at('quiver/0')) readyBow()
  }
  const aimFrom = new V3(),
    aimDir = new V3(),
    shoulder = new V3(),
    bowHand = new V3(),
    stringHand = new V3(),
    cheek = new V3(),
    bodyRight = new V3(),
    bowSide = new Quaternion(),
    bowUp = new V3(),
    handleAt = new V3()
  // Hits stop the fighters for a moment and shake the view.
  const impact = new Impact()
  const straw = strawPuff(host.scene)
  const hitLog = new HitLog()
  const edge = {
    base: new V3(),
    tip: new V3(),
    last: [new V3(), new V3()] as const,
    valid: false,
  }
  const targets: Target[] = []
  let focus: Target | undefined
  let mark: Target | undefined
  let strikeFacing = 0
  let strikeCount = 0
  /** Seconds since the last sidestep or roll, and an attack pressed in it. */
  let dodged = Infinity
  let kept: 'light' | 'heavy' | undefined
  /** How fast the stroke runs beside the clock (hit-stop, recovery). */
  let flow = 1
  const trail = bladeTrail(host.scene)
  let mainItem: string | undefined
  /** Faces a target close by within `cone` of `yaw`, or `yaw` itself. */
  function aimAt(at: { x: number; z: number }, yaw: number, cone = 1.6, track=false) {
    if(track)mark=undefined
    let best = yaw,
      closest = 2.92
    for (const target of targets) {
      if (!target.active()) continue
      const dx = target.capsule.x - at.x,
        dz = target.capsule.z - at.z
      const distance = Math.hypot(dx, dz)
      const toward = Math.atan2(-dx, -dz)
      const off = Math.atan2(Math.sin(toward - yaw), Math.cos(toward - yaw))
      const score=distance+.32*Math.abs(off)
      if (score < closest && Math.abs(off) < cone) {
        closest = score
        if(track)mark=target
        best = toward
      }
    }
    return best
  }

  return {
    blade,
    strike,
    guard,
    bow,
    impact,
    straw,
    targets,
    /** The straw dummy on the course: it sways and puffs straw when struck. */
    addDummy(dummy: { sway: { push(dx: number, dz: number, force: number): void } }, active: () => boolean) {
      targets.push({
        id: 'dummy',
        capsule: dummyTarget,
        active,
        struck(contact, dx, dz) {
          const force = Math.min(1, contact.travel / 0.12)
          dummy.sway.push(dx, dz, force)
          host.play('straw', Math.min(1, contact.travel / 0.1))
          impact.hit(0.5 * force)
          const [x, y, z] = contact.point
          straw.burst(x, y, z, dx, dz, force)
        },
      })
    },
    /** The bag changed: a bow taken off is lowered, a new main hand starts sheathed. */
    bagChanged() {
      if (bag.equipment.at('ranged/0')?.item !== bowItem) bow.reset()
      if (mainItem !== bag.equipment.mainHand()?.id) {
        mainItem = bag.equipment.mainHand()?.id
        blade.reset()
        strike.reset()
        guard.reset()
      }
    },
    /** After a load, a trade or a new game: everything lowered, the bow's draw from the skill. */
    rearm() {
      bow.reset()
      bow.drawSeconds = drawTime(game)
      mainItem = bag.equipment.mainHand()?.id
      blade.reset()
      strike.reset()
      guard.reset()
    },
    /** Travel: the bow lowered and any stroke or guard dropped. */
    settle() {
      bow.reset()
      strike.reset()
      guard.reset()
    },
    /** Boarding a boat: everything put away. */
    stow() {
      bow.reset()
      guard.reset()
      blade.reset()
      strike.reset()
    },
    get lowFocus() { return !!focus?.head },
    get shielded() { return bag.equipment.at('offHand/0')?.item === 'northbound:round-shield' },
    /** A fight within a few steps, weapon in hand: Space dodges instead of jumping. */
    engaged(at: { x: number; z: number }) {
      return blade.state === 'drawn' && bow.state === 'away' && targets.some((t) =>
        t.health && t.active() && Math.hypot(t.capsule.x - at.x, t.capsule.z - at.z) < 4.2 && t.health().engaged)
    },
    /** Who the view keeps in sight: the same nearby threat through a swing.
     * Manual camera turns override this in view.follow, and backing away
     * releases the camera, a little later than it takes hold. */
    follow(at:{x:number;z:number}){
      if(blade.state!=='drawn' || bow.state!=='away'){focus=undefined;return}
      let next:Target|undefined,best=Infinity
      for(const target of targets){
        if(!target.health || !target.active())continue
        const {x,z}=target.capsule
        const d=Math.hypot(at.x-x,at.z-z)
        if(d>(target.head ? 3.35 : target===focus ? 5.2 : 4.4)||!target.health().engaged)continue
        const off=Math.atan2(at.x-x,at.z-z)-view.heading
        const score=d-.58*Math.cos(off)-(target===focus ? .48 : 0)-(strike.playing&&target===mark?1.1:0)
        if(score<best){next=target;best=score}
      }
      focus=next
      return next?.capsule
    },
    /** Fixed tick: a stroke, a drawn bow or a guard decides where the traveller faces. */
    steer(command: Command, at: { x: number; z: number }) {
      // Follow a single opponent during wind-up. Once the edge arrives,
      // preserve the attack line so a sidestep can still evade it.
      if (strike.committed) {
        command.jump = false
        const target=mark?.active()?mark.capsule:undefined
        const x=target?target.x-at.x:0,z=target?target.z-at.z:0
        const d=Math.hypot(x,z)
        if(target) strike.targetDistance=d
        if(target && d<3.4 && strike.time<strike.stroke.hit[0]){
          const angle=Math.atan2(-x,-z)-strikeFacing
          if(Math.cos(angle)>0)strikeFacing+=Math.atan2(Math.sin(angle),Math.cos(angle))
        }
        command.face=strikeFacing
        command.pace='walk'
        const stride=strike.kind==='heavy' ? .24 : .4
        const forward=-Math.sin(strikeFacing)*command.x-Math.cos(strikeFacing)*command.z
        const close=target && d<1.18 ? Math.max(0,forward) : 0
        command.x=(command.x+Math.sin(strikeFacing)*close)*stride
        command.z=(command.z+Math.cos(strikeFacing)*close)*stride
        command.turnToFace=true
        if(strike.kind==='throw') {
          command.x=command.z=0
        }
        // The stroke's own footwork carries the body in.
        const lunge=strike.lunge*flow
        if(lunge>.05) command.burst={
          x:command.x*speeds.walk-Math.sin(strikeFacing)*lunge,
          z:command.z*speeds.walk-Math.cos(strikeFacing)*lunge,
        }
      } else if (strike.playing && (command.x || command.z)) {
        // The blade is through: walk out of the recovery.
        strike.leave()
      } else if (bow.aiming) {
        // Drawing: walk slowly, facing where the view looks.
        command.jump = false
        command.face = view.yaw
        command.pace = 'walk'
      } else if (guard.held) {
        // Guarding: face the opponent (or the view) and step carefully.
        command.jump = false
        // Any opponent close by, even behind the view.
        command.face = aimAt(at, view.heading, Math.PI + 0.1)
        // Standing, turn at once; moving, strafe at a walk.
        command.pace = command.x || command.z ? 'walk' : 'jog'
      }
    },
    /**
     * The frame's weapon work: keys, hit-stop, the blade, stroke, guard and
     * bow, and arrows in flight. Returns the fighters' slowed time step.
     */
    update({ pose, frame, onBoat, busy, evading, live: liveView, outside, abroad = false, input }: ArmsFrame) {
      const { meshy, worn } = host
      const archery = host.archery()
      const contest = host.contest()
      const sheathable = !!meshy?.armed && !!worn?.canSheathe('mainHand')
      const id = bag.equipment.mainHand()?.id
      const arm = bag.equipment.at('offHand/0')
      const shield = !!arm && bag.equipment.registry.find(arm.item)?.equip?.family === 'shield'
      const shieldOnly = shield && !id
      const carried = !!meshy?.armed && !onBoat && (heldProps.has(id ?? '') || shieldOnly)
      if (!carried && !sheathable && !(strike.playing && strike.kind==='throw')) blade.reset()
      const live = (sheathable || carried) && !onBoat && !busy && liveView
      let attack = input.takeAttack()
      let heavy = !!input.takeHeavy?.()
      // An attack pressed in a dodge follows straight out of it.
      dodged = evading ? 0 : dodged + frame
      if (evading) {
        if (attack || heavy) kept = heavy ? 'heavy' : 'light'
      } else if (kept) {
        attack ||= kept === 'light'
        heavy ||= kept === 'heavy'
        kept = undefined
      }
      const kick = input.takeKick?.() && pose.grounded
      const castKey = input.takeCast?.()
      guard.bonus = id===ravenbite ? .09 : 0
      const draw = input.takeDraw()
      if (input.takeBow() && !onBoat && !busy && liveView) {
        if (bow.state !== 'away') bow.toggle()
        else if (blade.state !== 'sheathed')
          host.say('[X] Put your weapon away first')
        else if (!readyBow()) host.say('You carry no bow.')
        else bow.toggle()
      }
      const bowOut = bow.state !== 'away'
      let throwing = false
      if (castKey && liveView && !busy && !onBoat && !bowOut && !strike.committed) {
        if (!outside) host.say('Not in here.')
        else if (!thrown.recover(pose)) {
          if (id===javelin) throwing=true
          else host.say('No throwing spear in hand.')
        }
      }
      if (carried && live && !bowOut && (kick || attack || heavy || throwing || input.guarding) && blade.state === 'sheathed') {
        if (sheathable) blade.toggle()
        else blade.ready(true)
      }
      if ((kick || attack || heavy || throwing) && live && !bowOut && meshy?.canStrike) {
        const kind = kick ? 'kick' : shieldOnly ? 'bash' : throwing ? 'throw' : heavy ? 'heavy' :
          guard.counter>0 ? 'counter' : input.guarding && shield ? 'bash' : 'light'
        const pace = kick ? 1 : id==='northbound:dane-axe' ? .84 : id===javelin ? 1.15 : 1
        const side = input.guardSide ?? 0
        const way: Way | undefined = dodged < .4 ? 'dodge' : pose.grounded && pose.speed > 4.2 ? 'rush' :
          side > .5 ? 'left' : side < -.5 ? 'right' : undefined
        strike.length = reachOf(worn?.node('mainHand'))
        strike.press(blade,kind,pace,styleFor(bag.equipment.mainHand()?.equip),way)
      }
      if (draw && live && !bowOut && !strike.playing && !strike.queued) {
        if (sheathable) blade.toggle()
        else blade.ready(!blade.inHand)
      }
      // Hit-stop: the fighters' clocks slow for a moment after a blow.
      const slowed = impact.update(frame)
      const fight = frame * slowed
      view.shake(impact.shake)
      // A loop on the belt or a back sling releases faster than a scabbard.
      blade.update(carried && sheathable ? fight*3.2 : fight)
      const swingBefore = strike.time
      // Spend less time returning to idle between cuts. Keep the actual hit
      // window and the slower recovery of a heavy blow.
      const returning=strike.playing && strike.time>strike.stroke.hit[1] && strike.kind!=='throw'
      const tempo=returning ? (strike.kind==='heavy' ? 1.16 : strike.queued ? 1.64 : 1.35) : 1
      strike.update(fight*tempo, blade)
      flow = slowed*tempo
      if(returning && live && input.guarding && !strike.committed && !strike.queued)strike.reset()
      guard.update(
        fight,
        live && !bowOut && !!meshy?.canGuard && input.guarding,
        blade,
        strike,
        input.guardSide ?? 0,
      )
      const motor = host.motor()
      // The reticle and the arrow must agree on the nearest obstruction.
      function cast(a: Vec, b: Vec) {
        const blocker = motor.castSegment(a, b)
        const animal = outside ? host.hunting?.cast(a, b) : undefined
        return animal && (!blocker || animal.fraction < blocker.fraction) ? animal : blocker
      }
      thrown.step(busy || !liveView ? 0 : fight,outside,(a,b)=>{
        const hit=cast(a,b)
        if(!hit)return
        if('animal' in hit)return {kind:'animal',id:hit.animal,fraction:hit.fraction}
        return {kind:hit.resident?'resident':'scenery',id:hit.resident,fraction:hit.fraction}
      })
      for (const event of bow.update(fight, {
        aim: bowOut && !busy && !onBoat && input.guarding,
        loose: bowOut && (attack || heavy) && !busy,
        arrows: arrowsLeft(bag),
      })) {
        if (event.kind === 'empty') host.say('No arrows left.')
        if (event.kind === 'loose' && archery) {
          // Aim where the view's centre falls, from the bow hand.
          camera.getWorldDirection(aimDir)
          aimFrom.copy(camera.position).addScaledVector(aimDir, 200)
          const seen = cast(camera.position, aimFrom)
          if (seen) aimFrom.lerpVectors(camera.position, aimFrom, seen.fraction)
          spendArrow()
          host.redrawBag()
          contest.loose(archery.loose(bowHand, aimFrom, event.power), pose)
          host.play('swing', 0.45)
        }
      }
      view.zoom(bow.aiming ? Math.min(1, bow.draw * 3) : 0)
      archery?.showMark(bow.aiming)
      // Arrows in flight, and what they strike.
      for (const shot of archery?.update(fight, (a, b) => outside || abroad ? cast(a, b) : undefined, !abroad) ?? []) {
        if (shot.kind === 'animal') {
          const result = host.hunting?.hit(shot.id)
          if (result) host.say(result)
          bow.drawSeconds = drawTime(game)
        }
        contest.shot(shot)
        if (shot.kind === 'target') {
          practice(game, 'archery', 1 + shot.score / 5)
          bow.drawSeconds = drawTime(game)
        }
        if (shot.kind === 'target')
          host.say(
            shot.score === 10
              ? 'Bullseye! 10'
              : `${shot.score} point${shot.score === 1 ? '' : 's'}`,
          )
        else if (shot.kind === 'resident' && !host.roadArrow(shot.id))
          host.say('"Watch where you shoot!"')
      }
      archery?.near(abroad ? Infinity : pose.x, pose.z)
      contest.update(frame, pose)
      if (strike.count !== strikeCount) {
        // A new stroke aims where the view is headed, or at a target close
        // by and roughly ahead.
        strikeCount = strike.count
        strikeFacing = aimAt(pose, view.heading, 1.65, true)
        strike.focus(
          mark ? Math.hypot(mark.capsule.x - pose.x, mark.capsule.z - pose.z) : Infinity,
          !!mark?.head, mark?.health?.().hp,
        )
      }
      if (
        strike.playing &&
        swingBefore < strike.stroke.hit[0] &&
        strike.time >= strike.stroke.hit[0]
      )
        host.play('swing', .55 + .55 * strike.force)
      return fight
    },
    /** The bow on the back, or in hand: the bow arm toward the aim, the drawing hand to the cheek. */
    poseBow(pose: Pose) {
      const { meshy, worn } = host
      const archery = host.archery()
      if (!meshy) return
      const back = worn?.node('ranged')
      if (back) back.visible = bow.inHand <= .5
      const quiver = worn?.node('quiver')
      const phase = bow.retrieval
      const fetching = quiver && bow.inHand > 0 && phase < 1
      const arrow = bow.inHand > 0 && phase >= taken && arrowsLeft(bag) > 0
      if (quiver) fillQuiver(quiver, (bag.equipment.at('quiver/0')?.count ?? 0) - Number(arrow))
      if (bow.inHand > 0 && archery) {
        const { leftShoulder, head } = meshy.bones
        const follow = bow.nocking > 0 ? Math.max(0, 1 - phase * 3) : 0
        const raise = Math.min(1, bow.draw * 3 + follow)
        bodyRight.set(Math.cos(pose.yaw), 0, -Math.sin(pose.yaw))
        // At rest the bow is held low and forward; drawn, along the view.
        aimDir.set(-Math.sin(pose.yaw), -0.75, -Math.cos(pose.yaw)).normalize()
        if (raise > 0) {
          camera.getWorldDirection(aimFrom)
          aimDir.lerp(aimFrom, raise).normalize()
        }
        leftShoulder.getWorldPosition(shoulder)
        bowHand.copy(shoulder).addScaledVector(aimDir, 0.6)
        head.getWorldPosition(cheek)
        cheek.addScaledVector(bodyRight, 0.07).add(new V3(0, -0.06, 0))
        // The arrow lies over the bow hand, so that is where the string is taken.
        bowUp.set(0, 1, 0).applyQuaternion(bowTurn(aimDir, bowSide))
        stringHand
          .copy(bowHand)
          .addScaledVector(bowUp, arrowRest.y)
          .addScaledVector(aimDir, -0.12)
          .lerp(cheek, Math.max(bow.draw, follow))
        const reach = fetching ? retrieve(quiver, phase, stringHand, bodyRight) : 0
        const nocked = fetching ? Math.max(0, (phase - taken) / (1 - taken)) : 1
        meshy.aim(bowHand, stringHand, bowUp, bowRadius, bow.inHand, Math.max(reach, bow.inHand), nocked * nocked * (3 - 2 * nocked) * bow.inHand)
        const hands = grasp(meshy.model)
        hands.take('Left', bowHand, bowUp, bowRadius, bow.inHand)
        // It lets go to loose, and closes again on the next arrow.
        hands.hook('Right', fetching && phase < taken - .07 ? 0 : 1)
      }
      archery?.pose(
        bow.inHand,
        bowHand,
        stringHand,
        aimDir,
        arrow,
        phase,
        bow.draw,
      )
    },
    /** Closes the hand on the sheathed grip as it draws or lets go. */
    closeGrip() {
      const { meshy, worn } = host
      const node = worn?.node('mainHand')
      if (!meshy || !node || !blade.reach || !worn?.gripTarget('mainHand', grip.position, grip.rotation)) return
      meshy.reach(grip.position, grip.rotation, blade.reach)
      const { at, along, radius } = handleOf(node)
      grasp(meshy.model).take('Right', node.localToWorld(handleAt.copy(at)), aimDir.copy(along).transformDirection(node.matrixWorld), radius, blade.reach)
    },
    /** The blade sweeps from last frame's place to this one's; each target is hit once a stroke. */
    sweep(pose: Pose) {
      if (strike.playing && strike.kind==='throw' && strike.time>=forms.cast.hit[0] && released!==strike.count) {
        const item=host.worn?.node('mainHand')
        if (item?.visible && item.name==='gear:'+javelin) {
          released=strike.count
          thrown.release(item)
        }
      }
      const shield = strike.playing && strike.kind==='bash' && host.worn?.node('offHand')
      let held = false
      if (strike.playing && strike.kind==='kick') {
        // Sweep the animated boot. No blade contact can leak into a kick.
        const foot=host.meshy?.bones.rightFoot
        if (foot) {
          foot.getWorldPosition(edge.base)
          edge.tip.copy(edge.base)
          edge.tip.x-=.21*Math.sin(pose.yaw)
          edge.tip.z-=.21*Math.cos(pose.yaw)
          held=true
        }
      } else if (shield && shield.visible) {
        shield.localToWorld(edge.base.set(-.095,-.12,0))
        shield.localToWorld(edge.tip.set(-.095,.36,0))
        held=true
      } else if (strike.kind!=='bash' || !strike.playing)
        held=!!host.worn?.bladeSegment('mainHand', edge.base, edge.tip)
      if (held && edge.valid && strike.cutting) {
        // Resolve the first obstruction first, regardless of registration order.
        const contacts: {target: Target; contact: Contact}[] = []
        const a = edge.last[0].toArray(), b = edge.last[1].toArray()
        const c = edge.base.toArray(), d = edge.tip.toArray()
        for (const target of targets) {
          if (!target.active()) continue
          const body = sweepHit(a, b, c, d, target.capsule)
          const head = target.head && sweepHit(a,b,c,d,target.head)
          const contact = head && (!body || head.at < body.at) ? head : body
          if (contact) contacts.push({ target, contact })
        }
        contacts.sort((a, b) => a.contact.at - b.contact.at)
        for (const { target, contact } of contacts) {
          if (!target.active() || !hitLog.first(strike.count, target.id)) continue
          const hp = target.health?.().hp
          target.struck(contact, contact.point[0] - pose.x, contact.point[2] - pose.z)
          if (strike.caught) break
          if (hp !== undefined) {
            if ((target.health?.().hp ?? hp) >= hp) continue
            if (target.bleeds && strike.kind !== 'kick' && strike.kind !== 'bash')
              host.wound?.(strike.force)
            if (strike.finishing && target === mark) {
              impact.hit(1)
            }
          }
          strike.contact()
        }
      }
      trail.update(held && strike.cutting && strike.kind !== 'kick' && strike.kind !== 'bash', edge.base, edge.tip, strike.force)
      edge.valid = held
      edge.last[0].copy(edge.base)
      edge.last[1].copy(edge.tip)
    },
  }
}

export type Arms = ReturnType<typeof arms>
